// What the tank puts in the tray menu: a status line and a list of items, from the summary of the
// tank. The host adds its own items (mode, settings, Quit) and sends the id of a chosen item back to `onMenu`.

/** The status line: what the player can do now ("Fish can eat · an egg is waiting"). */
export function statusLine(summary) {
  const parts = [];
  if (summary.fishCount > 0 && summary.canFeed) parts.push('The fish can eat');
  if (summary.eggs > 0)
    parts.push(summary.eggs === 1 ? 'An egg is waiting' : `${summary.eggs} eggs are waiting`);
  return parts.length ? parts.join(' · ') : 'Nothing to do right now';
}

/**
 * The items of the tank, in menu order. An item with an `id` can be chosen; one without is a greyed line that says
 * why something is not possible. Food is not collected (DEC-120): "Feed fish" drops one flake for the fish that has
 * waited longest, "Feed everyone" one for each fish that may eat.
 * @param {{canFeed: boolean, fishCount: number, eggs: number, eggReady: boolean, feeding: boolean}} summary
 * @returns {{id?: string, label: string, enabled?: boolean}[]}
 */
export function menuItems(summary) {
  const items = [];

  // Feeding. A fish may eat twice in 24 hours; when none may, the item says so.
  const blocked = summary.fishCount === 0 || !summary.canFeed;
  if (blocked) {
    items.push({ label: 'The fish have eaten enough for today' });
  } else {
    items.push({ id: 'feed', label: 'Feed fish' });
    items.push(
      summary.feeding
        ? { id: 'stopFeeding', label: 'Stop feeding' }
        : { id: 'feedEveryone', label: 'Feed everyone' },
    );
  }
  if (summary.feeding && blocked) items.push({ id: 'stopFeeding', label: 'Stop feeding' });

  // Hatch egg: only while an egg is waiting.
  if (summary.eggs > 0) {
    items.push(
      summary.eggReady
        ? { id: 'hatch', label: 'Hatch egg' }
        : { label: 'An egg is waiting (the tank is full)' },
    );
  }
  return items;
}
