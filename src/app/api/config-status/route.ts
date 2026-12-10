import { NextResponse } from "next/server";
import { isFirebaseConfigured } from "@/lib/firebase/client";

export async function GET() {
  return NextResponse.json({
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    firebaseConfigured: isFirebaseConfigured(),
  });
}
