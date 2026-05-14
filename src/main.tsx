import { StrictMode } from "react";
import { ClerkProvider, useAuth } from "@clerk/clerk-react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ConvexReactClient } from "convex/react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

const clerkKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;
const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;
const hasCloud = Boolean(clerkKey && convexUrl);
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

const root = createRoot(document.getElementById("root")!);

root.render(
  <StrictMode>
    {hasCloud && convex ? (
      <ClerkProvider publishableKey={clerkKey!}>
        <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
          <App cloudEnabled />
        </ConvexProviderWithClerk>
      </ClerkProvider>
    ) : (
      <App cloudEnabled={false} />
    )}
  </StrictMode>,
);
