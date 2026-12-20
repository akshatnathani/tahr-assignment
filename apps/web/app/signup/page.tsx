import { AccountPage } from "@/components/account-page";

export const metadata = { title: "Create account · TAHR" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  return <AccountPage mode="signup" next={typeof next === "string" ? next : undefined} />;
}
