import { EventPage } from "@/components/event-page";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <EventPage id={(await params).id} dashboard />;
}
