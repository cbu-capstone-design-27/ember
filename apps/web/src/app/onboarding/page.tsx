// Sign-up step 2: which tools the team uses. Also where a user lands if they
// signed up but never picked sources (or, later, signed in with GitHub).

import type { Metadata } from "next";
import { BarePage, Intro } from "../../components/bare-page.tsx";
import { SourcesForm } from "../../components/source-picker.tsx";
import { requireUser } from "../../lib/session.ts";
import { Steps } from "../(auth)/steps.tsx";

export const metadata: Metadata = { title: "Pick your sources" };

export default async function OnboardingPage() {
  const user = await requireUser("/onboarding");
  const firstName = user.name.split(/\s+/)[0] || user.name;
  return (
    <BarePage>
      <Steps current={2} />
      <Intro title={<>Which tools does your team use, {firstName}?</>}>
        Pick every one your team works in. Nothing connects yet, but GitHub, Jira and Slack come with a preview
        workspace, so the dashboard and the graph have data right away. You can change this in Settings.
      </Intro>
      <SourcesForm initial={user.sources} mode="onboarding" />
    </BarePage>
  );
}
