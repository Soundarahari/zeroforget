import { NextResponse } from "next/server";
import * as webpush from "web-push";

export async function POST(req: Request) {
  try {
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;

    if (!publicKey || !privateKey) {
      return NextResponse.json(
        { sent: 0, skipped: "VAPID keys not configured" },
        { status: 200 }
      );
    }

    webpush.setVapidDetails(
      "mailto:notifications@zeroforget.app",
      publicKey,
      privateKey
    );

    const body = (await req.json()) as {
      subscription?: webpush.PushSubscription;
      title?: string;
      message?: string;
      reminderId?: string;
    };

    if (!body.subscription?.endpoint) {
      return NextResponse.json({ sent: 0 }, { status: 200 });
    }

    await webpush.sendNotification(
      body.subscription,
      JSON.stringify({
        title: body.title || "ZeroForget Alert!",
        body: body.message || "Time to take action!",
        reminderId: body.reminderId || "",
        url: body.reminderId
          ? `/?alarm=${encodeURIComponent(body.reminderId)}`
          : "/",
      })
    );

    return NextResponse.json({ sent: 1 });
  } catch (err) {
    console.warn("web-push send warning:", err);
    return NextResponse.json({ sent: 0 }, { status: 200 });
  }
}
