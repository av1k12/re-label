import { trackingUrl } from "@/lib/tracking";

export function TrackingLine({ number }: { number: string }) {
  return (
    <p className="mt-3 text-sm">
      Tracking:{" "}
      <a href={trackingUrl(number)} target="_blank" rel="noreferrer" className="font-medium text-rose underline">
        {number}
      </a>
    </p>
  );
}
