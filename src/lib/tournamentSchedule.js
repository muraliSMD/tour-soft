import Tournament from '@/models/Tournament';
import Registration from '@/models/Registration';

const DEFAULT_DURATION_MINUTES = 180; // 3 hours fallback when startTime is set without endTime

/**
 * Normalize a Date or ISO string to YYYY-MM-DD (UTC date key).
 */
export function toDateKey(value) {
    if (!value) return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString().split('T')[0];
}

/**
 * Parse "HH:MM" (24h) into minutes from midnight (0..1439). Returns null if invalid/empty.
 */
export function parseTimeToMinutes(timeStr) {
    if (!timeStr || typeof timeStr !== 'string') return null;
    const m = timeStr.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Format "HH:MM" (24h) into "9:00 AM" / "4:30 PM".
 */
export function formatTime12h(timeStr) {
    const mins = parseTimeToMinutes(timeStr);
    if (mins === null) return '';
    const h24 = Math.floor(mins / 60);
    const m = mins % 60;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Format YYYY-MM-DD or Date into a readable string like "22 Dec 2026".
 */
export function formatShortDate(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
    });
}

/**
 * Format combined date & time label, e.g. "25 Dec 2026, 9:00 AM – 1:00 PM".
 */
export function formatTournamentSchedule(tournament) {
    const datePart = formatShortDate(tournament?.startDate);
    const startT = formatTime12h(tournament?.startTime);
    const endT = formatTime12h(tournament?.endTime);
    const timePart = startT && endT ? `${startT} – ${endT}` : startT || '';
    if (datePart && timePart) return `${datePart}, ${timePart}`;
    return datePart || timePart || '';
}

/**
 * Return normalized { start, end } YYYY-MM-DD date range for a tournament.
 * Returns null if the tournament has no startDate set yet.
 */
export function getTournamentDateRange(tournament) {
    const start = toDateKey(tournament?.startDate);
    if (!start) return null;
    const rawEnd = toDateKey(tournament?.endDate);
    const end = rawEnd && rawEnd >= start ? rawEnd : start;
    return { start, end };
}

/**
 * Resolve daily time window [startMin, endMin) in minutes from midnight.
 * If no startTime is configured, returns full day [0, 1440).
 */
function getTimeWindowMinutes(tournament) {
    const startMin = parseTimeToMinutes(tournament?.startTime);
    if (startMin === null) {
        return { startMin: 0, endMin: 1440, hasExplicitTime: false };
    }
    const rawEnd = parseTimeToMinutes(tournament?.endTime);
    const endMin =
        rawEnd !== null && rawEnd > startMin
            ? rawEnd
            : Math.min(1440, startMin + DEFAULT_DURATION_MINUTES);
    return { startMin, endMin, hasExplicitTime: true };
}

/**
 * True if two tournaments overlap on the same date AND time window.
 * - Different dates: false (no conflict)
 * - Same single date & both have startTime: true only if time windows overlap
 * - Same date & either has no startTime (all-day): true
 */
export function doTournamentsOverlapOnDate(tournamentA, tournamentB) {
    const rangeA = getTournamentDateRange(tournamentA);
    const rangeB = getTournamentDateRange(tournamentB);
    if (!rangeA || !rangeB) return false;

    const datesOverlap = rangeA.start <= rangeB.end && rangeB.start <= rangeA.end;
    if (!datesOverlap) return false;

    const isSingleDaySameDate =
        rangeA.start === rangeA.end &&
        rangeB.start === rangeB.end &&
        rangeA.start === rangeB.start;

    if (isSingleDaySameDate) {
        const winA = getTimeWindowMinutes(tournamentA);
        const winB = getTimeWindowMinutes(tournamentB);
        if (winA.hasExplicitTime && winB.hasExplicitTime) {
            return winA.startMin < winB.endMin && winB.startMin < winA.endMin;
        }
    }

    return true;
}

/**
 * Build a safe identity key for email-less internal members (requires name + normalized phone).
 */
export function buildMemberIdentityKey(name = '', phone = '') {
    const n = String(name || '').trim().toLowerCase();
    const p = String(phone || '').replace(/\D/g, '');
    if (!n) return '';
    return `${n}::${p}`;
}

/**
 * Find all players who are already confirmed in ANOTHER active/draft tournament
 * that overlaps on the same date AND time as `targetTournament`.
 */
export async function findSameDateConflicts(targetTournament) {
    const conflictByEmail = new Map();
    const conflictByUserId = new Map();
    const conflictByMemberKey = new Map();

    const targetRange = getTournamentDateRange(targetTournament);
    if (!targetRange || !targetTournament?._id) {
        return { conflictByEmail, conflictByUserId, conflictByMemberKey };
    }

    const otherTournaments = await Tournament.find({
        _id: { $ne: targetTournament._id },
        status: { $in: ['Draft', 'Active'] },
        startDate: { $ne: null }
    })
        .select('_id title startDate endDate startTime endTime status')
        .lean();

    const overlappingTournaments = otherTournaments.filter((other) =>
        doTournamentsOverlapOnDate(targetTournament, other)
    );

    if (overlappingTournaments.length === 0) {
        return { conflictByEmail, conflictByUserId, conflictByMemberKey };
    }

    const tournamentMap = new Map(overlappingTournaments.map((t) => [String(t._id), t]));
    const overlappingIds = overlappingTournaments.map((t) => t._id);

    const regs = await Registration.find({
        tournament: { $in: overlappingIds },
        status: { $ne: 'rejected' }
    })
        .select('tournament user teamMembers')
        .lean();

    for (const reg of regs) {
        const t = tournamentMap.get(String(reg.tournament));
        if (!t) continue;
        const scheduleLabel = formatTournamentSchedule(t);
        const info = {
            tournamentId: String(t._id),
            tournamentTitle: t.title,
            startDate: t.startDate,
            startTime: t.startTime || '',
            endTime: t.endTime || '',
            dateLabel: scheduleLabel || formatShortDate(t.startDate)
        };

        // Only count confirmed/accepted registrations as schedule conflicts.
        // Pending partner invites do NOT lock a player until they accept.
        const hasPendingMember = (reg.teamMembers || []).some((m) => m?.inviteStatus === 'pending');

        if (reg.user && !hasPendingMember) {
            const uKey = String(reg.user);
            if (!conflictByUserId.has(uKey)) conflictByUserId.set(uKey, info);
        }

        for (const m of reg.teamMembers || []) {
            if (m?.inviteStatus === 'pending' || m?.inviteStatus === 'declined') continue;
            const normEmail = (m?.email || '').trim().toLowerCase();
            if (normEmail && !conflictByEmail.has(normEmail)) {
                conflictByEmail.set(normEmail, info);
            }
            const memberKey = buildMemberIdentityKey(m?.name, m?.phone);
            if (memberKey && !conflictByMemberKey.has(memberKey)) {
                conflictByMemberKey.set(memberKey, info);
            }
        }
    }

    return { conflictByEmail, conflictByUserId, conflictByMemberKey };
}
