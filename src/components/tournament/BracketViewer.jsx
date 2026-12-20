"use client";

import React from 'react';
import Link from 'next/link';
import { Trophy } from 'lucide-react';

const MatchNode = ({ match, interactive = false }) => {
    const isBye = Boolean(
        match.isBye ||
        match.team1?.name?.toUpperCase() === 'BYE' ||
        match.team2?.name?.toUpperCase() === 'BYE'
    );

    const statusBadge = isBye
        ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
        : match.status === 'completed'
            ? 'bg-green-500/15 text-green-400'
            : match.status === 'in-progress'
                ? 'bg-blue-500/15 text-blue-400 animate-pulse'
                : 'bg-white/5 text-text-muted';

    const content = (
        <div className={`w-64 sm:w-72 bg-surface border rounded-lg overflow-hidden flex flex-col shadow-lg relative z-10 transition-all ${
            isBye ? 'border-amber-500/30' : 'border-white/10'
        } ${interactive && !isBye ? 'hover:border-primary/50 hover:shadow-primary/10 cursor-pointer' : ''}`}>
            <div className="flex justify-between items-center px-3 py-1.5 bg-white/5 border-b border-white/5 gap-1.5">
                <span className="text-xs text-text-muted font-medium truncate">
                    Match #{match.matchNumber}{match.group ? ` · ${match.group}` : ''}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                    {match.courtNumber && !isBye && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/30">
                            C{match.courtNumber}
                        </span>
                    )}
                    <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${statusBadge}`}>
                        {isBye ? 'BYE' : match.status === 'in-progress' ? 'LIVE' : match.status}
                    </span>
                </div>
            </div>

            {/* Team 1 */}
            <div className={`flex justify-between items-center px-4 py-2.5 transition-colors ${match.winner === 'team1' ? 'bg-green-500/10' : match.winner === 'team2' ? 'bg-red-500/5' : ''}`}>
                <span className={`text-sm font-medium truncate pr-2 ${
                    match.team1?.name?.toUpperCase() === 'BYE'
                        ? 'text-amber-400 italic font-semibold'
                        : match.winner === 'team1'
                            ? 'text-green-400 font-semibold'
                            : 'text-white'
                }`}>
                    {match.team1?.name}
                </span>
                <span className={`font-mono text-sm font-bold ${match.winner === 'team1' ? 'text-green-400' : 'text-white'}`}>
                    {isBye ? (match.winner === 'team1' ? 'ADV' : '—') : (match.team1?.score ?? 0)}
                </span>
            </div>

            <div className="h-[1px] bg-white/5 w-full" />

            {/* Team 2 */}
            <div className={`flex justify-between items-center px-4 py-2.5 transition-colors ${match.winner === 'team2' ? 'bg-green-500/10' : match.winner === 'team1' ? 'bg-red-500/5' : ''}`}>
                <span className={`text-sm font-medium truncate pr-2 ${
                    match.team2?.name?.toUpperCase() === 'BYE'
                        ? 'text-amber-400 italic font-semibold'
                        : match.winner === 'team2'
                            ? 'text-green-400 font-semibold'
                            : 'text-white'
                }`}>
                    {match.team2?.name}
                </span>
                <span className={`font-mono text-sm font-bold ${match.winner === 'team2' ? 'text-green-400' : 'text-white'}`}>
                    {isBye ? (match.winner === 'team2' ? 'ADV' : '—') : (match.team2?.score ?? 0)}
                </span>
            </div>
        </div>
    );

    if (interactive && !isBye && match._id) {
        return <Link href={`/dashboard/matches/${match._id}/score`}>{content}</Link>;
    }
    return content;
};

const GroupStandings = ({ matches }) => {
    const stats = {};

    matches.forEach(match => {
        [match.team1, match.team2].forEach(team => {
            if (team?.name && !stats[team.name]) {
                stats[team.name] = { name: team.name, played: 0, won: 0, lost: 0, diff: 0, points: 0 };
            }
        });

        if (match.status === 'completed' && match.winner) {
            const winnerName = match.winner === 'team1' ? match.team1.name : match.team2.name;
            const loserName = match.winner === 'team1' ? match.team2.name : match.team1.name;
            const winScore = match.winner === 'team1' ? match.team1.score : match.team2.score;
            const loseScore = match.winner === 'team1' ? match.team2.score : match.team1.score;

            stats[winnerName].played += 1;
            stats[winnerName].won += 1;
            stats[winnerName].points += 2;
            stats[winnerName].diff += (winScore - loseScore);

            stats[loserName].played += 1;
            stats[loserName].lost += 1;
            stats[loserName].diff += (loseScore - winScore);
        }
    });

    const standings = Object.values(stats).sort((a, b) => b.points - a.points || b.won - a.won || b.diff - a.diff);

    return (
        <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
                <thead className="text-xs text-text-muted uppercase bg-white/5">
                    <tr>
                        <th className="px-3 py-2 rounded-tl-lg">Team</th>
                        <th className="px-2.5 py-2 text-center">P</th>
                        <th className="px-2.5 py-2 text-center">W</th>
                        <th className="px-2.5 py-2 text-center">L</th>
                        <th className="px-2.5 py-2 text-center">PD</th>
                        <th className="px-3 py-2 text-center rounded-tr-lg">Pts</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                    {standings.map((team, idx) => (
                        <tr key={team.name} className={idx % 2 === 0 ? 'bg-white/0' : 'bg-white/[0.02]'}>
                            <td className="px-3 py-2 font-medium text-white">{team.name}</td>
                            <td className="px-2.5 py-2 text-center text-text-muted">{team.played}</td>
                            <td className="px-2.5 py-2 text-center text-green-400">{team.won}</td>
                            <td className="px-2.5 py-2 text-center text-red-400">{team.lost}</td>
                            <td className="px-2.5 py-2 text-center text-text-muted">{team.diff > 0 ? `+${team.diff}` : team.diff}</td>
                            <td className="px-3 py-2 text-center font-bold text-primary">{team.points}</td>
                        </tr>
                    ))}
                    {standings.length === 0 && (
                        <tr><td colSpan="6" className="text-center p-4 text-text-muted">No participants yet</td></tr>
                    )}
                </tbody>
            </table>
        </div>
    );
};

const GroupStageViewer = ({ matches, interactive }) => {
    const groups = matches.reduce((acc, match) => {
        const groupName = match.group || 'Group A';
        if (!acc[groupName]) acc[groupName] = [];
        acc[groupName].push(match);
        return acc;
    }, {});

    const sortedGroupNames = Object.keys(groups).sort();

    return (
        <div className="space-y-8">
            {sortedGroupNames.map(groupName => (
                <div key={groupName} className="bg-surface p-4 sm:p-6 rounded-xl border border-white/5 shadow-sm">
                    <h3 className="text-lg sm:text-xl font-bold text-white mb-5 border-b border-white/10 pb-2">{groupName}</h3>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
                        <div>
                            <h4 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Standings</h4>
                            <GroupStandings matches={groups[groupName]} />
                        </div>
                        <div>
                            <h4 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Matches</h4>
                            <div className="flex flex-col gap-3">
                                {groups[groupName].map(match => (
                                    <MatchNode key={match._id} match={match} interactive={interactive} />
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
};

const KnockoutBracketView = ({ matches, interactive }) => {
    // Group strictly by numeric round so columns always flow left-to-right
    const roundMap = new Map();
    matches.forEach((match) => {
        const roundNum = match.round || 1;
        if (!roundMap.has(roundNum)) {
            roundMap.set(roundNum, []);
        }
        roundMap.get(roundNum).push(match);
    });

    const sortedRoundNumbers = Array.from(roundMap.keys()).sort((a, b) => a - b);

    const getRoundTitle = (roundNum, roundMatches) => {
        if (roundMatches.some(m => m.group === 'Final')) return 'Final';
        if (roundMatches.some(m => m.group?.startsWith('Semi Final'))) return 'Semi-Finals';
        if (roundMatches.some(m => m.group?.startsWith('Quarter Final'))) return 'Quarter-Finals';
        return `Round ${roundNum}`;
    };

    return (
        <div className="relative group/bracket">
            <div className="overflow-x-auto pb-6 no-scrollbar scroll-smooth">
                <div className="flex gap-8 sm:gap-12 min-w-max p-2 sm:p-4">
                    {sortedRoundNumbers.map(roundNum => {
                        const roundMatches = roundMap.get(roundNum).sort((a, b) => (a.matchNumber || 0) - (b.matchNumber || 0));
                        return (
                            <div key={roundNum} className="flex flex-col gap-5">
                                <h3 className="text-xs sm:text-sm font-bold text-primary text-center border-b border-white/5 pb-2.5 uppercase tracking-widest bg-white/5 py-1.5 rounded-t-lg">
                                    {getRoundTitle(roundNum, roundMatches)}
                                </h3>
                                <div className="flex flex-col gap-5 justify-center flex-1">
                                    {roundMatches.map((match) => (
                                        <MatchNode key={match._id} match={match} interactive={interactive} />
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
            <div className="absolute right-0 top-0 bottom-6 w-10 bg-gradient-to-l from-background to-transparent pointer-events-none md:hidden" />
        </div>
    );
};

const BracketViewer = ({ matches = [], format, interactive = false }) => {
    if (!matches || matches.length === 0) {
        return <div className="text-text-muted text-center p-8">No matches generated yet.</div>;
    }

    // Check for completed Final to display Champion banner
    const finalMatch = matches.find(m => m.group === 'Final' && m.status === 'completed' && m.winner);
    const championName = finalMatch
        ? (finalMatch.winner === 'team1' ? finalMatch.team1?.name : finalMatch.team2?.name)
        : null;

    const leagueMatches = matches.filter(m => m.type === 'League');
    const knockoutMatches = matches.filter(m => m.type !== 'League');

    const isLeagueTournament =
        leagueMatches.length > 0 ||
        (format && (format.includes('League') || format.includes('Round Robin')));

    const isPoolKoMatch = (m) => /^Pool\s+[A-Z0-9]+$/i.test((m.group || '').trim());
    const poolKoMatches = !isLeagueTournament ? knockoutMatches.filter(isPoolKoMatch) : [];
    const interPoolPlayoffMatches = !isLeagueTournament ? knockoutMatches.filter(m => !isPoolKoMatch(m)) : [];
    const isMultiPoolKnockout = poolKoMatches.length > 0;

    // Group Pool Knockout matches by Pool name
    const poolGroups = isMultiPoolKnockout
        ? Array.from(
              poolKoMatches.reduce((map, m) => {
                  const pName = (m.group || '').trim();
                  if (!map.has(pName)) map.set(pName, []);
                  map.get(pName).push(m);
                  return map;
              }, new Map()).entries()
          ).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
        : [];

    return (
        <div className="space-y-8">
            {championName && (
                <div className="p-5 sm:p-6 rounded-xl bg-gradient-to-r from-yellow-500/15 via-primary/15 to-secondary/15 border border-yellow-500/30 text-center">
                    <div className="inline-flex items-center gap-2 text-yellow-400 text-xs font-bold uppercase tracking-widest mb-1">
                        <Trophy size={16} /> Tournament Champion
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-white">{championName}</div>
                </div>
            )}

            {/* If League tournament has Playoffs generated, render Knockout Playoffs above Group Stage */}
            {isLeagueTournament ? (
                <>
                    {knockoutMatches.length > 0 && (
                        <div className="space-y-3">
                            <h3 className="text-base sm:text-lg font-bold text-white">Knockout Playoffs</h3>
                            <KnockoutBracketView matches={knockoutMatches} interactive={interactive} />
                        </div>
                    )}
                    {leagueMatches.length > 0 && (
                        <div className="space-y-3">
                            {knockoutMatches.length > 0 && (
                                <h3 className="text-base sm:text-lg font-bold text-white">Group Stage</h3>
                            )}
                            <GroupStageViewer matches={leagueMatches} interactive={interactive} />
                        </div>
                    )}
                </>
            ) : isMultiPoolKnockout ? (
                <div className="space-y-8">
                    {interPoolPlayoffMatches.length > 0 && (
                        <div className="space-y-3">
                            <h3 className="text-base sm:text-lg font-bold text-primary flex items-center gap-2">
                                <Trophy size={18} />
                                Inter-Pool Knockout Playoffs
                            </h3>
                            <KnockoutBracketView matches={interPoolPlayoffMatches} interactive={interactive} />
                        </div>
                    )}

                    <div className="space-y-6">
                        {poolGroups.map(([poolName, pMatches]) => {
                            const maxRound = pMatches.reduce((max, m) => Math.max(max, m.round || 1), 1);
                            const latestPoolMatches = pMatches.filter(m => (m.round || 1) === maxRound);
                            const poolWinner =
                                latestPoolMatches.length === 1 &&
                                latestPoolMatches[0].status === 'completed' &&
                                latestPoolMatches[0].winner
                                    ? (latestPoolMatches[0].winner === 'team1'
                                        ? latestPoolMatches[0].team1?.name
                                        : latestPoolMatches[0].team2?.name)
                                    : null;

                            return (
                                <div key={poolName} className="bg-surface/70 border border-white/10 rounded-xl p-4 sm:p-5 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                                        <h3 className="text-base sm:text-lg font-bold text-white">{poolName}</h3>
                                        {poolWinner ? (
                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-green-500/15 text-green-400 border border-green-500/30">
                                                <Trophy size={13} />
                                                Pool Winner: {poolWinner}
                                            </span>
                                        ) : (
                                            <span className="text-xs text-text-muted">
                                                {pMatches.filter(m => m.status === 'completed').length}/{pMatches.length} matches completed
                                            </span>
                                        )}
                                    </div>
                                    <KnockoutBracketView matches={pMatches} interactive={interactive} />
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : (
                <KnockoutBracketView matches={matches} interactive={interactive} />
            )}
        </div>
    );
};

export default BracketViewer;
