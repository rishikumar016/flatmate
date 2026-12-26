import type { Metadata } from "next";
import { RoomsView } from "./RoomsView";

export const metadata: Metadata = { title: "Rooms" };

export default function Page() {
  return <RoomsView />;
}
