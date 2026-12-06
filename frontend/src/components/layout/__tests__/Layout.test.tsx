import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router";
import { Layout } from "../Layout";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { useSessionsStore } from "@/stores/sessions";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const sessions = [
  {
    session_id: "session-1",
    title: "A very long session title that must truncate",
  },
];

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => ({
      "app.version": "v0.1.20",
      "layout.agent": "Chat",
      "layout.alphaZoo": "Alpha Zoo",
      "layout.cancel": "Cancel",
      "layout.collapse": "Collapse",
      "layout.confirm": "Confirm",
      "layout.correlation": "Correlation Matrix",
      "layout.dark": "Dark",
      "layout.delete": "Delete",
      "layout.expand": "Expand",
      "layout.home": "Home",
      "layout.language": "Language",
      "layout.light": "Light",
      "layout.mainNavigation": "Main navigation",
      "layout.newChat": "New Chat",
      "layout.noSessions": "No sessions yet",
      "layout.showAll": "Show all",
      "layout.newConversation": "New conversation",
      "layout.about": "About",
      "layout.aboutTitle": "About Omega AI",
      "layout.aboutDescription": "Version information",
      "layout.aboutClose": "Close",
      "navigation.groups.workspace": "Workspace",
      "navigation.groups.analysis": "Analysis",
      "navigation.groups.operations": "Operations",
      "navigation.groups.more": "More",
      "layout.rename": "Rename",
      "layout.reports": "Reports",
      "layout.runtime": "Runtime",
      "layout.sessions": "Sessions",
      "layout.settings": "Settings",
      "layout.sidebar": "Omega AI sidebar",
      "layout.skipToMain": "Skip to main content",
    })[key] ?? key,
    i18n: {
      language: "en",
      languages: ["en"],
      changeLanguage: vi.fn().mockResolvedValue(undefined),
    },
  }),
}));

vi.mock("@/hooks/useDarkMode", () => ({
  useDarkMode: () => ({ dark: false, toggle: vi.fn() }),
}));

vi.mock("@/lib/api", () => ({
  api: {
    listSessions: vi.fn().mockResolvedValue([
      {
        session_id: "session-1",
        title: "A very long session title that must truncate",
      },
    ]),
    deleteSession: vi.fn().mockResolvedValue(undefined),
    renameSession: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("@/stores/agent", () => ({
  useAgentStore: (selector: (state: {
    sseStatus: string;
    sseRetryAttempt: number;
    streamingSessionId: null;
  }) => unknown) => selector({
    sseStatus: "connected",
    sseRetryAttempt: 0,
    streamingSessionId: null,
  }),
}));

function SwitchSessionButton({ to }: { to: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(`/agent?session=${to}`)}>
      Switch session
    </button>
  );
}

function renderWithSwitch(to: string) {
  return render(
    <MemoryRouter initialEntries={["/agent?session=session-1"]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/agent" element={<SwitchSessionButton to={to} />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={["/agent"]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/agent" element={<div>Agent content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("Layout accessibility", () => {
  beforeEach(() => {
    window.localStorage.removeItem("qa-sidebar");
    useSessionsStore.getState().reset();
    vi.mocked(toast.error).mockClear();
    vi.mocked(api.listSessions).mockReset().mockResolvedValue(sessions as never);
    vi.mocked(api.renameSession).mockReset().mockResolvedValue({ status: "ok" });
    vi.mocked(api.deleteSession).mockReset().mockResolvedValue({ status: "ok" });
  });
  it("pins About and Settings in the footer, with About opening version details", () => {
    renderLayout();

    const about = screen.getByRole("button", { name: "About" });
    expect(about).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Settings" }).some((link) => link.getAttribute("href") === "/settings")).toBe(true);
    fireEvent.click(about);
    expect(screen.getByRole("dialog", { name: "About Omega AI" })).toHaveTextContent("v0.1.20");
  });

  it("dismisses the About dialog with Escape and returns focus to its trigger", () => {
    renderLayout();

    const about = screen.getByRole("button", { name: "About" });
    about.focus();
    fireEvent.click(about);
    const dialog = screen.getByRole("dialog", { name: "About Omega AI" });
    const close = screen.getByRole("button", { name: "Close" });
    expect(close).toHaveFocus();

    fireEvent.keyDown(close, { key: "Tab" });
    expect(close).toHaveFocus();

    fireEvent.keyDown(dialog, { key: "Escape" });

    expect(screen.queryByRole("dialog", { name: "About Omega AI" })).not.toBeInTheDocument();
    expect(about).toHaveFocus();
  });

  it("moves through the language menu with arrow keys and restores focus on Escape", async () => {
    renderLayout();

    const trigger = screen.getByRole("button", { name: "Language" });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "ArrowDown" });

    const english = await screen.findByRole("button", { name: "English" });
    await waitFor(() => expect(english).toHaveFocus());

    fireEvent.keyDown(english, { key: "Escape" });

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
  });

  it("shows at most five sessions and offers Show all", async () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ session_id: `session-${i}`, title: `Chat ${i}` }));
    vi.mocked(api.listSessions).mockResolvedValueOnce(many as never);
    renderLayout();
    await screen.findByText("Chat 0");
    expect(screen.getByText("Chat 4")).toBeInTheDocument();
    expect(screen.queryByText("Chat 5")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show all Sessions" }));
    expect(await screen.findByText("Chat 6")).toBeInTheDocument();
  });

  it("labels landmarks, brand, main content, and the new-chat affordance", () => {
    renderLayout();

    expect(screen.getByRole("complementary", { name: "Omega AI sidebar" })).toHaveClass("max-md:w-[52px]");
    expect(screen.getByRole("navigation", { name: "Main navigation" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Omega AI" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New Chat" })).toHaveAttribute("title", "New Chat");
    expect(screen.getByText("Skip to main content")).toHaveAttribute("href", "#main");
    expect(screen.getByRole("main")).toHaveAttribute("id", "main");
    expect(screen.getByRole("main").parentElement).toHaveClass("relative");
    // Regression: <main> is a flex item inside a flex-col/overflow-hidden
    // parent. Without min-h-0, a flex item's default min-height:auto lets it
    // grow past its allotted space to fit tall content (e.g. a long
    // generated report) instead of respecting its own overflow-auto -- the
    // excess then gets hard-clipped by the parent's overflow-hidden with no
    // scrollbar at all, rather than scrolling into view.
    expect(screen.getByRole("main")).toHaveClass("flex-1", "min-h-0", "overflow-auto");
  });

  it("exposes session actions on keyboard focus and labels the rename input", async () => {
    renderLayout();

    const title = await screen.findByText(sessions[0].title);
    expect(title).toHaveClass("min-w-0", "truncate");

    const renameButton = screen.getByRole("button", { name: /^Rename/i });
    expect(renameButton.parentElement).toHaveClass("md:group-focus-within:opacity-100");
    fireEvent.click(renameButton);

    expect(screen.getByRole("textbox", { name: `Rename: ${sessions[0].title}` })).toHaveClass(
      "focus:ring-2",
      "focus:ring-ring",
    );
  });

  it("does not crash when localStorage access is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });

    expect(() => renderLayout()).not.toThrow();
  });

  it("uses button disclosure semantics for the language switcher", () => {
    renderLayout();

    const languageButton = screen.getByRole("button", { name: "Language" });
    expect(languageButton).toHaveAttribute("aria-expanded", "false");
    expect(languageButton).not.toHaveAttribute("aria-haspopup");
  });

  it("synchronizes the sidebar preference from another tab", () => {
    window.localStorage.setItem("qa-sidebar", "expanded");
    renderLayout();
    const sidebar = screen.getByRole("complementary", { name: "Omega AI sidebar" });
    expect(sidebar).toHaveClass("md:w-[212px]");

    window.localStorage.setItem("qa-sidebar", "collapsed");
    fireEvent(window, new StorageEvent("storage", { key: "qa-sidebar" }));

    expect(sidebar).toHaveClass("md:w-[76px]");
  });

  it("peeks open on hover and focus, then returns to the icon rail", () => {
    window.localStorage.setItem("qa-sidebar", "collapsed");
    renderLayout();
    const sidebar = screen.getByRole("complementary", { name: "Omega AI sidebar" });
    expect(sidebar).toHaveClass("md:w-[76px]");

    const panel = sidebar.querySelector("[data-rail-panel]");
    const feature = screen.getByRole("link", { name: "Chat" });

    fireEvent.mouseOver(sidebar, { relatedTarget: document.body });
    // Peeking floats the panel over the content instead of reflowing the page.
    expect(panel).toHaveClass("md:absolute");
    expect(panel).toHaveClass("md:w-[212px]");
    expect(sidebar).toHaveClass("md:w-[76px]");
    expect(feature.textContent).toBe("Chat");

    fireEvent.mouseOut(sidebar, { relatedTarget: document.body });
    expect(panel).not.toHaveClass("md:absolute");

    fireEvent.focus(feature);
    expect(panel).toHaveClass("md:absolute");

    fireEvent.blur(feature, { relatedTarget: document.body });
    expect(panel).not.toHaveClass("md:absolute");
    expect(sidebar).toHaveClass("md:w-[76px]");
  });

  it("pins from the header and collapses again when a feature is selected", () => {
    window.localStorage.setItem("qa-sidebar", "collapsed");
    renderLayout();
    const sidebar = screen.getByRole("complementary", { name: "Omega AI sidebar" });
    expect(sidebar).toHaveClass("md:w-[76px]");

    fireEvent.click(screen.getByRole("button", { name: "Expand" }));
    expect(sidebar).toHaveClass("md:w-[212px]");
    expect(window.localStorage.getItem("qa-sidebar")).toBe("expanded");

    fireEvent.click(screen.getByRole("link", { name: "Chat" }));
    expect(sidebar).toHaveClass("md:w-[76px]");
    expect(window.localStorage.getItem("qa-sidebar")).toBe("collapsed");
  });

  it("shows a connection failure instead of an empty history, and retries", async () => {
    vi.mocked(api.listSessions).mockRejectedValueOnce(new Error("Backend unavailable"));
    renderLayout();
    expect(await screen.findByRole("alert")).toHaveTextContent("Backend unavailable");
    expect(screen.queryByText("No sessions yet")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "connection.retry" }));
    expect(await screen.findByText(sessions[0].title)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("retains the rename draft and surfaces a failed save", async () => {
    vi.mocked(api.renameSession).mockRejectedValueOnce(new Error("Rename failed"));
    renderLayout();
    await screen.findByText(sessions[0].title);
    fireEvent.click(screen.getByRole("button", { name: /^Rename/i }));
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "My renamed chat" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Rename failed"));
    expect(input).toHaveValue("My renamed chat");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByText("My renamed chat")).toBeInTheDocument();
  });

  it("keeps a failed deletion visible so it can be retried", async () => {
    vi.mocked(api.deleteSession).mockRejectedValueOnce(new Error("Delete failed"));
    renderLayout();
    await screen.findByText(sessions[0].title);
    fireEvent.click(screen.getByRole("button", { name: /^Delete/i }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Delete failed"));
    expect(screen.getByText(sessions[0].title)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(screen.queryByText(sessions[0].title)).not.toBeInTheDocument());
  });

  it("does not submit rename twice when Enter is followed by blur", async () => {
    let complete!: (value: { status: string }) => void;
    vi.mocked(api.renameSession).mockReturnValueOnce(new Promise((resolve) => { complete = resolve; }));
    renderLayout();
    await screen.findByText(sessions[0].title);
    fireEvent.click(screen.getByRole("button", { name: /^Rename/i }));
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "Renamed once" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.blur(input);
    expect(api.renameSession).toHaveBeenCalledOnce();
    await act(async () => complete({ status: "ok" }));
    expect(screen.getByText("Renamed once")).toBeInTheDocument();
  });

  it.each(["rename", "delete"])("does not let a stale list undo a completed %s", async (action) => {
    const { container } = renderLayout();
    await screen.findByText(sessions[0].title);
    let resolveList!: (value: typeof sessions) => void;
    vi.mocked(api.listSessions)
      .mockReturnValueOnce(new Promise((resolve) => { resolveList = resolve; }) as never)
      .mockResolvedValueOnce(action === "rename" ? [{ ...sessions[0], title: "New title" }] : []);
    act(() => window.dispatchEvent(new Event("focus")));

    if (action === "rename") {
      fireEvent.click(screen.getByRole("button", { name: /^Rename/i }));
      fireEvent.change(screen.getByRole("textbox"), { target: { value: "New title" } });
      fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
      await screen.findByText("New title");
    } else {
      fireEvent.click(screen.getByRole("button", { name: /^Delete/i }));
      fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
      await waitFor(() => expect(screen.queryByText(sessions[0].title)).not.toBeInTheDocument());
    }
    await act(async () => resolveList(sessions));
    expect(screen.queryByText(sessions[0].title)).not.toBeInTheDocument();
    if (action === "rename") expect(screen.getByText("New title")).toBeInTheDocument();
    expect(container.querySelector("aside .animate-pulse")).toBeNull();
  });

  it("does not re-list when switching to a session that is already listed", async () => {
    vi.mocked(api.listSessions).mockResolvedValue([
      ...sessions,
      { session_id: "session-2", title: "Second session" },
    ] as never);
    renderWithSwitch("session-2");
    await screen.findByText(sessions[0].title);
    await waitFor(() => expect(api.listSessions).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "Switch session" }));

    await act(async () => {});
    expect(api.listSessions).toHaveBeenCalledTimes(1);
  });

  it("re-lists once without a skeleton when switching to an unlisted session", async () => {
    const { container } = renderWithSwitch("session-from-feishu");
    await screen.findByText(sessions[0].title);
    vi.mocked(api.listSessions).mockReturnValueOnce(new Promise(() => {}));

    fireEvent.click(screen.getByRole("button", { name: "Switch session" }));

    await waitFor(() => expect(api.listSessions).toHaveBeenCalledTimes(2));
    expect(container.querySelector("aside .animate-pulse")).toBeNull();
    expect(screen.getByText(sessions[0].title)).toBeInTheDocument();
  });

  it("keeps history, new chat and language reachable with a collapsed sidebar", async () => {
    window.localStorage.setItem("qa-sidebar", "collapsed");
    renderLayout();
    const trigger = screen.getByRole("button", { name: "Sessions" });
    expect(screen.queryByRole("link", { name: "New Chat" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Language" })).toBeInTheDocument();
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(await screen.findByText(sessions[0].title)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New Chat" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
  });
});
