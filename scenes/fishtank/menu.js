// What the tank puts in the tray menu: one item. The host adds its own items (mode, settings, Quit) and sends the id
// of a chosen item back to `onMenu`.

/**
 * The items of the tank, in menu order. "Feed fish" drops a few flakes; it is for fun and always there (DEC-125).
 * @returns {{id: string, label: string}[]}
 */
export const menuItems = () => [{ id: 'feed', label: 'Feed fish' }];
