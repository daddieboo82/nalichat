// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import InviteNewUser from "@/components/admin/InviteNewUser";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn(), invite: vi.fn() }));
vi.mock("@/api/base44Client", () => ({ base44: { auth: { inviteUser: mocks.invite } } }));
vi.mock("@/lib/AuthContext", () => ({ useAuth: mocks.useAuth }));

describe("admin account invitations", () => {
  beforeEach(() => {
    mocks.useAuth.mockReset();
    mocks.invite.mockReset();
    mocks.useAuth.mockReturnValue({ user: { role: "admin" } });
  });
  afterEach(cleanup);

  it("does not render the invitation form for a standard user", () => {
    mocks.useAuth.mockReturnValue({ user: { role: "user" } });
    render(<InviteNewUser />);
    expect(screen.queryByRole("button", { name: "Send invitation" })).toBeNull();
  });

  it("sends one native invitation for a normalized email and a standard role", async () => {
    let resolve;
    mocks.invite.mockReturnValue(new Promise(done => { resolve = done; }));
    render(<InviteNewUser />);
    const email = screen.getByRole("textbox", { name: "New user email" });
    fireEvent.change(email, { target: { value: "Artist+qa@Example.com" } });
    const button = screen.getByRole("button", { name: "Send invitation" });
    fireEvent.submit(button.closest("form"));
    fireEvent.submit(button.closest("form"));
    expect(mocks.invite).toHaveBeenCalledTimes(1);
    expect(mocks.invite).toHaveBeenCalledWith("artist+qa@example.com", "user");
    resolve({ success: true });
    expect((await screen.findByRole("status")).textContent).toContain("Invitation sent");
    expect(email.value).toBe("");
  });

  it("does not claim success for a forbidden invitation or expose raw errors", async () => {
    mocks.invite.mockRejectedValue({ status: 403, message: "internal details" });
    render(<InviteNewUser />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "artist@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("admin session");
    expect(alert.textContent).not.toContain("internal details");
    expect(screen.queryByRole("status")).toBeNull();
  });
});
