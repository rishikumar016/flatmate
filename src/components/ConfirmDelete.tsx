"use client";

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";

/** A delete link that asks first. */
export function ConfirmDelete({
  link, title, text, confirm, keep, pending, error, onConfirm,
}: {
  link: string; title: string; text: string; confirm: string; keep: string;
  pending: boolean; error?: string; onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="link" size="text" className="text-destructive hover:text-destructive" />}>{link}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <FieldError>{error}</FieldError>}
        <AlertDialogFooter>
          <AlertDialogCancel size="sm">{keep}</AlertDialogCancel>
          <AlertDialogAction size="sm" variant="destructive" disabled={pending} onClick={onConfirm}>{pending ? "Deleting…" : confirm}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
