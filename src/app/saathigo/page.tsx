import Link from "next/link";
import { SaathiGoApp } from "@/components/roadrider/RoadRiderApp";
import type { Service } from "@/components/roadrider/ui";
import type { Screen } from "@/components/roadrider/nav";

function parseService(raw?: string): Service {
  if (raw === "rides" || raw === "food" || raw === "grocery" || raw === "courier") {
    return raw;
  }
  return "food";
}

function parseScreen(raw?: string): Screen {
  if (raw === "orders" || raw === "navcart" || raw === "account") {
    return raw;
  }
  return "home";
}

export default async function SaathiGoPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string; screen?: string }>;
}) {
  const resolved = await searchParams;
  const initialService = parseService(resolved.service);
  const initialScreen = parseScreen(resolved.screen);

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "linear-gradient(160deg, #181a2f 0%, #242e49 46%, #54162b 82%, #b4182d 100%)",
        padding: "16px 20px 40px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          maxWidth: "1120px",
          margin: "0 auto 14px",
        }}
      >
        <Link
          href="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            minHeight: "48px",
            padding: "8px 18px",
            borderRadius: "999px",
            background: "#242e49",
            color: "#fff4ef",
            border: "1px solid rgba(253, 164, 129, 0.5)",
            fontSize: "15px",
            fontWeight: 700,
            textDecoration: "none",
            boxShadow: "0 8px 20px rgba(24, 26, 47, 0.35)",
          }}
        >
          ← Awaaz Assistant
        </Link>
        <span
          style={{
            fontWeight: 800,
            fontSize: "17px",
            color: "#fda481",
            letterSpacing: "0.02em",
          }}
        >
          SaathiGo Web
        </span>
      </div>
      <SaathiGoApp
        initialScreen={initialScreen}
        initialService={initialService}
        variant="embedded"
      />
    </div>
  );
}
