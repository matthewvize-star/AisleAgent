export type SpeechEvent =
  | { type: 'correction'; itemId: string; itemName: string; correction: string }
  | { type: 'missed-item' | 'passed-item'; itemId: string; itemName: string }
  | { type: 'missed-items'; items: ReadonlyArray<{ itemId: string; description: string }> }
  | { type: 'aisle-complete'; aisleLabel: string }
  | { type: 'chatter' };

/** Random must return a value in [0, 1), like Math.random. */
export function phraseFor(event: SpeechEvent, random: () => number = Math.random): string {
  const phrases: string[] = (() => {
    switch (event.type) {
      case 'correction':
        return [
          `Correction for ${event.itemName}: ${event.correction}.`,
          `A quick correction about ${event.itemName}: ${event.correction}.`,
          `Let's update ${event.itemName}: ${event.correction}.`,
          `Sorry, for ${event.itemName}, ${event.correction}.`,
          `I've got a correction for ${event.itemName}: ${event.correction}.`,
        ];
      case 'missed-item':
        return [
          `Don't forget ${event.itemName}.`,
          `You still need ${event.itemName}.`,
          `Remember to pick up ${event.itemName}.`,
          `${event.itemName} is still on your list.`,
          `There's still ${event.itemName} to collect.`,
        ];
      case 'missed-items': {
        const names = event.items.map((item) => item.description).join(', ');
        return [
          `Don't forget ${names}.`,
          `You still need ${names}.`,
          `Remember to pick up ${names}.`,
          `Still on your list: ${names}.`,
          `There's still ${names} to collect.`,
        ];
      }
      case 'aisle-complete':
        return [
          `Well done, ${event.aisleLabel} is complete.`,
          `Great work finishing ${event.aisleLabel}.`,
          `That's everything in ${event.aisleLabel}. Nice work.`,
          `${event.aisleLabel} is all done. Well done.`,
          `Brilliant, you have finished ${event.aisleLabel}.`,
        ];
      case 'passed-item':
        return [
          `You may have passed ${event.itemName}.`,
          `It looks like ${event.itemName} might be behind you.`,
          `Did you pass ${event.itemName}?`,
          `${event.itemName} may be back the way you came.`,
          `You might have gone past ${event.itemName}.`,
        ];
      case 'chatter':
        return [
          'You are making good progress.',
          'Your shopping trip is coming along.',
          'Let me know when you are ready to move on.',
          'Take your time as you shop.',
          'I am here if you need a reminder.',
        ];
    }
  })();
  const value = random();
  if (!(value >= 0 && value < 1)) throw new RangeError('Random value must be in [0, 1)');
  return phrases[Math.floor(value * phrases.length)];
}
