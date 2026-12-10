// Server wrapper for On rotation (D19). The gate runs here so no placeholder row reaches production
// HTML: in production, any placeholder row in content/rotation.json hides the card entirely.
import rows from "@/content/rotation.json";
import { gateRows } from "@/lib/rotation";
import OnRotationCard from "./OnRotationCard";

export default function OnRotation() {
  const visible = gateRows(rows, process.env.VERCEL_ENV);
  if (!visible) return null;
  return <OnRotationCard rows={visible} />;
}
