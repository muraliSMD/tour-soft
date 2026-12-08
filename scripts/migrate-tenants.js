/**
 * One-time Multi-Tenant Backfill Migration Script
 *
 * Usage:
 *   node scripts/migrate-tenants.js --dry-run   # Preview changes without writing
 *   node scripts/migrate-tenants.js             # Apply migration
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');

const isDryRun = process.argv.includes('--dry-run');

// Load .env manually so no extra dependency is needed
function loadEnv() {
    const envPath = path.join(process.cwd(), '.env');
    if (!fs.existsSync(envPath)) return;
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) continue;
        const key = line.slice(0, eqIdx).trim();
        let val = line.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        if (!process.env[key]) {
            process.env[key] = val;
        }
    }
}

function generateTenantId() {
    return `ten_${crypto.randomBytes(6).toString('hex')}`;
}

async function run() {
    loadEnv();

    const uri = process.env.MONGODB_URI;
    if (!uri) {
        console.error('Error: MONGODB_URI is not set in .env or environment.');
        process.exit(1);
    }

    console.log(`Connecting to MongoDB... (${isDryRun ? 'DRY RUN' : 'LIVE MIGRATION'})`);
    await mongoose.connect(uri);
    const db = mongoose.connection.db;

    const academiesCol = db.collection('academies');
    const usersCol = db.collection('users');
    const tournamentsCol = db.collection('tournaments');
    const matchesCol = db.collection('matches');
    const registrationsCol = db.collection('registrations');
    const membersCol = db.collection('members');
    const attendancesCol = db.collection('attendances');

    // 1. Backfill tenantId on Academies
    const academies = await academiesCol.find({}).toArray();
    const academyTenantMap = new Map(); // academyIdStr -> tenantId
    let academiesUpdated = 0;

    for (const academy of academies) {
        let tenantId = academy.tenantId;
        if (!tenantId) {
            tenantId = generateTenantId();
            academiesUpdated++;
            if (!isDryRun) {
                await academiesCol.updateOne({ _id: academy._id }, { $set: { tenantId } });
            }
            console.log(`  [Academy] ${academy.name} (${academy._id}) -> ${tenantId}`);
        }
        academyTenantMap.set(academy._id.toString(), tenantId);
    }

    const fallbackTenantId = academies.length > 0 ? academyTenantMap.get(academies[0]._id.toString()) : null;

    // 2. Backfill tenantId on Users (admin & referee)
    const users = await usersCol.find({}).toArray();
    const userTenantMap = new Map(); // userIdStr -> tenantId
    let usersUpdated = 0;

    for (const user of users) {
        let tenantId = user.tenantId || null;

        if (!tenantId && (user.role === 'admin' || user.role === 'referee')) {
            const firstAssoc = user.associatedAcademies?.[0]?.academy;
            if (firstAssoc && academyTenantMap.has(firstAssoc.toString())) {
                tenantId = academyTenantMap.get(firstAssoc.toString());
            } else {
                const owned = academies.find(a => a.owner?.toString() === user._id.toString());
                if (owned) tenantId = academyTenantMap.get(owned._id.toString());
            }

            if (tenantId) {
                usersUpdated++;
                if (!isDryRun) {
                    await usersCol.updateOne({ _id: user._id }, { $set: { tenantId } });
                }
                console.log(`  [User] ${user.email} (${user.role}) -> ${tenantId}`);
            }
        }

        if (tenantId) {
            userTenantMap.set(user._id.toString(), tenantId);
        }
    }

    // 3. Backfill tenantId on Tournaments
    const tournaments = await tournamentsCol.find({}).toArray();
    const tournamentTenantMap = new Map(); // tournamentIdStr -> tenantId
    let tournamentsUpdated = 0;

    for (const t of tournaments) {
        let tenantId = t.tenantId || null;
        if (!tenantId) {
            if (t.academy && academyTenantMap.has(t.academy.toString())) {
                tenantId = academyTenantMap.get(t.academy.toString());
            } else if (t.user && userTenantMap.has(t.user.toString())) {
                tenantId = userTenantMap.get(t.user.toString());
            } else {
                tenantId = fallbackTenantId;
            }

            if (tenantId) {
                tournamentsUpdated++;
                if (!isDryRun) {
                    await tournamentsCol.updateOne({ _id: t._id }, { $set: { tenantId } });
                }
                console.log(`  [Tournament] ${t.title} (${t._id}) -> ${tenantId}`);
            }
        }
        if (tenantId) {
            tournamentTenantMap.set(t._id.toString(), tenantId);
        }
    }

    // 4. Backfill tenantId on Matches
    const matchesMissing = await matchesCol.find({ tenantId: { $exists: false } }).toArray();
    let matchesUpdated = 0;
    for (const m of matchesMissing) {
        const tenantId = (m.tournament && tournamentTenantMap.get(m.tournament.toString())) || fallbackTenantId;
        if (tenantId) {
            matchesUpdated++;
            if (!isDryRun) {
                await matchesCol.updateOne({ _id: m._id }, { $set: { tenantId } });
            }
        }
    }

    // 5. Backfill tenantId on Registrations
    const regsMissing = await registrationsCol.find({ tenantId: { $exists: false } }).toArray();
    let regsUpdated = 0;
    for (const r of regsMissing) {
        const tenantId = (r.tournament && tournamentTenantMap.get(r.tournament.toString())) || fallbackTenantId;
        if (tenantId) {
            regsUpdated++;
            if (!isDryRun) {
                await registrationsCol.updateOne({ _id: r._id }, { $set: { tenantId } });
            }
        }
    }

    // 6. Backfill tenantId on Members (Indoor Players)
    const members = await membersCol.find({}).toArray();
    const memberTenantMap = new Map();
    let membersUpdated = 0;

    for (const mem of members) {
        let tenantId = mem.tenantId || null;
        if (!tenantId) {
            if (mem.academy && academyTenantMap.has(mem.academy.toString())) {
                tenantId = academyTenantMap.get(mem.academy.toString());
            } else if (mem.user && userTenantMap.has(mem.user.toString())) {
                tenantId = userTenantMap.get(mem.user.toString());
            } else {
                tenantId = fallbackTenantId;
            }

            if (tenantId) {
                membersUpdated++;
                if (!isDryRun) {
                    await membersCol.updateOne({ _id: mem._id }, { $set: { tenantId } });
                }
            }
        }
        if (tenantId) {
            memberTenantMap.set(mem._id.toString(), tenantId);
        }
    }

    // 7. Backfill tenantId on Attendances & drop legacy unique index { date: 1, batch: 1 }
    const attendancesMissing = await attendancesCol.find({ tenantId: { $exists: false } }).toArray();
    let attendancesUpdated = 0;
    for (const att of attendancesMissing) {
        let tenantId = null;
        if (Array.isArray(att.records) && att.records.length > 0) {
            for (const rec of att.records) {
                if (rec.member && memberTenantMap.has(rec.member.toString())) {
                    tenantId = memberTenantMap.get(rec.member.toString());
                    break;
                }
            }
        }
        if (!tenantId) tenantId = fallbackTenantId;

        if (tenantId) {
            attendancesUpdated++;
            if (!isDryRun) {
                await attendancesCol.updateOne({ _id: att._id }, { $set: { tenantId } });
            }
        }
    }

    // Drop legacy attendance index if present
    if (!isDryRun) {
        try {
            const indexes = await attendancesCol.indexes();
            const legacyIdx = indexes.find(idx => idx.name === 'date_1_batch_1');
            if (legacyIdx) {
                await attendancesCol.dropIndex('date_1_batch_1');
                console.log('  [Index] Dropped legacy attendances index: date_1_batch_1');
            }
            await attendancesCol.createIndex({ tenantId: 1, date: 1, batch: 1 }, { unique: true });
            console.log('  [Index] Ensured per-tenant unique index: tenantId_1_date_1_batch_1');
        } catch (err) {
            console.warn('  [Index] Attendance index update skipped/warn:', err.message);
        }
    }

    console.log('\nMigration Summary:');
    console.log(`  Academies updated:     ${academiesUpdated}`);
    console.log(`  Users updated:         ${usersUpdated}`);
    console.log(`  Tournaments updated:   ${tournamentsUpdated}`);
    console.log(`  Matches updated:       ${matchesUpdated}`);
    console.log(`  Registrations updated: ${regsUpdated}`);
    console.log(`  Members updated:       ${membersUpdated}`);
    console.log(`  Attendances updated:   ${attendancesUpdated}`);
    console.log(isDryRun ? '\nDry run complete. Re-run without --dry-run to apply.' : '\nMigration complete.');

    await mongoose.disconnect();
}

run().catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
});
