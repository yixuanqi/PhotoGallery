// RC Park M1 preview. The frozen R7.1 build remains a separate release.
export const mixVersion = 'm1.1';
export const defaultEnabled = true;
export const maxQueuedSteps = 16;
export const lookAheadS = 0.012;
export const settingsKey = 'rc.audio.v1';

export function fromPercent(value) {
  return value > 0 ? 20 * Math.log10(value / 100) : -80;
}
export function toPercent({ gainDb }) {
  return Math.round(100 * 10 ** (gainDb / 20));
}
export function gainOf(channel) {
  return channel.muted || channel.gainDb <= -80 ? 0 : 10 ** (channel.gainDb / 20);
}

/** @returns {import('../../contracts/audio/data/settings.ts').MixSettings} */
export function readMix(input) {
  function channel(value, fallback, muted = false) {
    if (typeof value?.muted === 'boolean' && Number.isFinite(value.gainDb) &&
        value.gainDb >= -80 && value.gainDb <= 0) {
      return { muted:value.muted, gainDb:value.gainDb };
    }
    return { muted, gainDb:fromPercent(fallback) };
  }
  const v = input?.version === 1 ? input : null;
  const b = v?.buses;
  return { version:1, master:channel(v?.master,80), buses:{
    mechanical:channel(b?.mechanical,80), ground:channel(b?.ground,80),
    impact:channel(b?.impact,70), ambience:channel(b?.ambience,45),
    ui:channel(b?.ui,55), music:channel(b?.music,0,true)
  }};
}

export function readOverride(query) {
  return query.get('audio') === '0' ? 'off' : query.get('audio') === '1' ? 'on' : 'inherit';
}
