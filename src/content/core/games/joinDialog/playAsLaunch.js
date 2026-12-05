// Launches started by Play As. Play As shows its own joining screen for them
// (with the account and that account's server), so the normal one skips them.
const MAX_AGE_MS = 60000;
const playAsLaunches = new Set();

export function markPlayAsLaunch(joinAttemptId) {
    if (!joinAttemptId) return;
    playAsLaunches.add(joinAttemptId);
    setTimeout(() => playAsLaunches.delete(joinAttemptId), MAX_AGE_MS);
}

export function isPlayAsLaunch(launch) {
    const joinAttemptId = launch?.params?.get('joinAttemptId');
    return Boolean(joinAttemptId) && playAsLaunches.has(joinAttemptId);
}
