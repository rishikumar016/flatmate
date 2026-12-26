import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

export default function NotFound() {
  return (
    <main className="wrap py-12">
      <Empty>
        <EmptyHeader>
          <EmptyTitle><h1>We can’t find that page</h1></EmptyTitle>
          <EmptyDescription>The link may be old or mistyped.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent><Link href="/rooms" className={buttonVariants()}>Go to rooms</Link></EmptyContent>
      </Empty>
    </main>
  );
}
