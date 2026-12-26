import type { Metadata } from "next";
import { PostView } from "./PostView";

export const metadata: Metadata = { title: "Post a room" };

export default function Page() {
  return <PostView />;
}
