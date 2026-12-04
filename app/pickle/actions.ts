"use server";

import { buyItem, payGame, saveBakery, wearItem, worldPet, type PetView } from "@/lib/pet";
import type { GameId, Slot } from "@/lib/pickle/catalogue";
import { requireEditor } from "@/lib/session";

// Pickle's World (page.tsx). Each works on the World's Pickle (your own, or your business's, see
// worldPet) and returns how he is now; the
// catalogue sets the prices and the game caps, so nothing the browser sends can change them.
async function mine() {
  const { supabase, member, ctx } = await requireEditor();
  return { supabase, ...(await worldPet(supabase, member, ctx)) };
}

export async function buyPickleItem(id: string): Promise<PetView | null> {
  const { supabase, owner, earned } = await mine();
  return buyItem(supabase, owner, earned, id);
}

export async function wearPickleItem(slot: Slot, id: string | null): Promise<PetView | null> {
  const { supabase, owner, earned } = await mine();
  return wearItem(supabase, owner, earned, slot, id);
}

export async function payPickleGame(game: GameId, score: number) {
  const { supabase, owner, earned } = await mine();
  return payGame(supabase, owner, earned, game, score);
}

// Pickle's Bakery: save how it was left, and with `cash` turn crumbs into oatcakes.
export async function savePickleBakery(bakery: unknown, cash = false) {
  const { supabase, owner, earned } = await mine();
  return saveBakery(supabase, owner, earned, bakery, cash);
}
