// The reminder chime is the app's only sound: a short two-note chime, never music or a loop.
// Its volume, 0 to 100, from the saved settings, read for each reminder so a change applies at once. 0 is silent.
function chimeVolume(settings) {
  return settings.soundEnabled ? settings.soundVolume : 0;
}

module.exports = { chimeVolume };
