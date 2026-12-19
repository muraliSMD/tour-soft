import Academy from '@/models/Academy';

/**
 * Resolve the number of playing courts configured for a tournament's academy.
 * Falls back to 2 courts if the academy has not explicitly configured a count.
 */
export async function getAcademyCourtCount(tournament) {
    let academy = null;
    if (tournament?.academy) {
        if (typeof tournament.academy === 'object' && tournament.academy.numberOfCourts) {
            academy = tournament.academy;
        } else {
            academy = await Academy.findById(tournament.academy).select('numberOfCourts').lean();
        }
    }
    if (!academy && tournament?.tenantId) {
        academy = await Academy.findOne({ tenantId: tournament.tenantId }).select('numberOfCourts').lean();
    }

    const parsed = Number(academy?.numberOfCourts);
    if (Number.isFinite(parsed) && parsed >= 1) {
        return Math.min(50, Math.floor(parsed));
    }
    return 2;
}

/**
 * Round-robin court allocation (1-based: Court 1 .. Court N).
 */
export function allocateCourtNumber(zeroBasedIndex, numberOfCourts = 2) {
    const courts = Math.max(1, Number(numberOfCourts) || 2);
    return (Math.max(0, zeroBasedIndex) % courts) + 1;
}
