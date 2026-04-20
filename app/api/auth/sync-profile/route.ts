import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { ProvisioningError, provisionMemberAccount } from "@/backend/auth/provisioning";

const traceId = () => Math.random().toString(36).substring(7)

export async function POST() {
  const requestTrace = traceId()
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized", trace: requestTrace }, { status: 401 });
    }

    const result = await provisionMemberAccount({ userId });
    return NextResponse.json({ success: true, ...result, trace: requestTrace });
  } catch (error) {
    if (error instanceof ProvisioningError) {
      return NextResponse.json(
        {
          error: error.message,
          suggestedUsername: error.suggestedUsername,
          trace: requestTrace,
        },
        { status: error.status }
      );
    }

    return NextResponse.json({ error: "Internal server error", trace: requestTrace }, { status: 500 });
  }
}
