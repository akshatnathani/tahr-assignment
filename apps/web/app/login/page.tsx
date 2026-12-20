import { AccountPage } from "@/components/account-page";

export const metadata = { title: "Sign in · TAHR" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  return <AccountPage mode="login" next={typeof next === "string" ? next : undefined} />;
}
