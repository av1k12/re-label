import { connection } from "next/server";
import { ReferralPopup } from "@/components/ReferralPopup";
import { currentUser } from "@/lib/session";

export async function ReferralPopupMount() {
  await connection();
  const user = await currentUser();
  return <ReferralPopup signedIn={Boolean(user)} referralCode={user?.referralCode ?? null} />;
}
