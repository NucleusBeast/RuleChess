"use client";

import { ClerkProvider, useAuth } from "@clerk/nextjs";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import App from "../App";

const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const cloudEnabled = Boolean(clerkKey && convexUrl);
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

export function Providers() {
  if (!cloudEnabled || !convex || !clerkKey) {
    return <App cloudEnabled={false} />;
  }

  return (
    <ClerkProvider publishableKey={clerkKey}>
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        <App cloudEnabled />
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}
