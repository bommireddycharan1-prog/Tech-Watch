import { NextResponse } from "next/server";
import { ICON_PNG_BASE64 } from "@/lib/pwa-icons";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ name: string }> }
) {
  const { name } = await params;
  const b64 = ICON_PNG_BASE64[name];
  if (!b64) {
    return new NextResponse("Icon not found", { status: 404 });
  }

  const buffer = Buffer.from(b64, "base64");
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
