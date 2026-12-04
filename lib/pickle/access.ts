// Who gets a World key on a business's shared Pickle (a client's Overview). Clients' Pickle is
// usually the business's one, which has no shop of its own, so the key is off for them unless
// they're listed here. /pickle itself opens for any login, with their own Pickle.
const WORLD_GUESTS = new Set(["dylan@brewerytapnorwich.co.uk"]);

export const hasWorldKey = (email: string) => WORLD_GUESTS.has(email.toLowerCase());
