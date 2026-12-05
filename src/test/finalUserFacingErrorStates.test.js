// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';

async function readText(path) {
  return readFile(new URL(`../../${path}`, import.meta.url), 'utf8');
}

describe('final user-facing error states', () => {
  it('allows optional welcome tour navigation without claiming an unconfirmed preference save', async () => {
    const source = await readText('src/components/onboarding/WelcomeTour.jsx');
    expect(source).toContain('res?.data?.error || res?.data?.success !== true');
    expect(source).toContain('res?.data?.action !== "update_my_profile"');
    expect(source).toContain('res?.data?.userId !== id');
    expect(source).toContain('!res?.data?.updatedFields?.includes("welcome_tour_completed")');
    expect(source).toContain('Tour progress was not confirmed. You can still continue.');
    expect(source).toContain('if (activeAccount.current !== id) return;');
    expect(source).toContain('Promise.race');
  });

  it('distinguishes remix track loading failure from an empty library', async () => {
    const source = await readText('src/components/challenges/SubmitRemixModal.jsx');
    expect(source).toContain('const [tracksError, setTracksError] = useState(false);');
    expect(source).toContain("Couldn't load your published tracks.");
    expect(source).toContain('onClick={() => void loadTracks()}');
  });

  it('distinguishes admin auth failure from logged-out state', async () => {
    const source = await readText('src/pages/AdminDashboard.jsx');
    expect(source).toContain('const { user: currentUser, isLoadingAuth: isLoadingUser, authError } = useAuth();');
    expect(source).toContain("We couldn't verify your account. Refresh and try again.");
  });

  it('recovers ZIP export progress and surfaces source download failures', async () => {
    const helper = await readText('src/lib/downloadZip.js');
    const editor = await readText('src/components/studio/MultiTrackEditor.jsx');
    const queue = await readText('src/components/studio/StemQueue.jsx');

    expect(helper).toContain('if (!res.ok) {');
    expect(editor).toContain('toast.error("Couldn\'t export the selected tracks. Please try again.")');
    expect(editor).toContain('toast.error("Couldn\'t export all stems. Please try again.")');
    expect(editor).toContain('finally {\n      setZipping(false);');
    expect(queue).toContain('toast.error("Couldn\'t export the stem queue. Please try again.")');
    expect(queue).toContain('finally {\n      setExporting(false);');
  });

  it('surfaces AI assistant event entry-point failures', async () => {
    const source = await readText('src/components/AiAssistant.jsx');
    expect(source).toContain('void openChat(e.detail?.greeting).catch((error) => {');
    expect(source).toContain('toast.error("Couldn\'t open NALI.ai. Please try again.")');
    expect(source).toContain('setSendError(friendlyNaliError(err));');
    expect(source).toContain('<div role="alert"');
    expect(source).toContain('AI_DAILY_QUOTA_EXHAUSTED');
    expect(source).toContain('AI_NOT_ENTITLED');
  });

  it('surfaces global message auth, directory, and send failures', async () => {
    const source = await readText('src/components/GlobalMessageDialog.jsx');
    expect(source).toContain('isError: usersError');
    expect(source).toContain('if (res?.data?.error) throw new Error(res.data.error);');
    expect(source).toContain('Log in to send messages.');
    expect(source).toContain("Couldn't load people.");
    expect(source).toContain('onClick={() => void refetchUsers()}');
    expect(source).toContain('toast.error(error?.message === "moderated"');
    expect(source).toContain('created?.data?.success !== true');
    expect(source).toContain('conversation.participant_ids.includes(selectedUser.id)');
    expect(source).toContain('send?.data?.success !== true');
    expect(source).toContain('send?.data?.action !== "send"');
    expect(source).toContain('send?.data?.userId !== currentUser?.id');
    expect(source).toContain('send?.data?.conversationId !== conversation.id');
    expect(source).toContain('send?.data?.clientMessageKey !== clientMessageKey');
    expect(source).toContain('sentMessage?.client_message_key !== clientMessageKey');
    expect(source).toContain('Message send was not confirmed.');
  });
});
