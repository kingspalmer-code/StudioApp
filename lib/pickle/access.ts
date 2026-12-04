// Clients who get Pickle's World. A client's Pickle is their business's shared one (their
// Overview); for the logins listed here it gets a World key, and the World plays with that same
// Pickle (worldPet in lib/pet.ts). Anyone else in /pickle plays with their own.
const WORLD_GUESTS = new Set(["dylan@brewerytapnorwich.co.uk"]);

export const hasWorldKey = (email: string) => WORLD_GUESTS.has(email.toLowerCase());
