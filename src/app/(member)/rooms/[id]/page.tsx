import type { Metadata } from "next";
import { RoomView } from "./RoomView";

export const metadata: Metadata = { title: "Room" };

export default function Page() {
  return <RoomView />;
}
