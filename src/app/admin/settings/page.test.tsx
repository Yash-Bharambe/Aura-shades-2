import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import AdminSettingsPage from "./page";

const mocks = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

const fetchMock = vi.fn();

function response(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  mocks.push.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

describe("admin settings workspace", () => {
  it("renders all five tabs and keeps settings in the selected tab", async () => {
    fetchMock.mockResolvedValue(
      response({
        settings: {
          ...DEFAULT_SETTINGS,
          updatedAt: "2025-01-01T00:00:00.000Z",
          updatedBy: "admin@example.com",
        },
        integrations: { payments: "MOCK", shipping: "LIVE" },
      })
    );
    render(<AdminSettingsPage />);

    expect(await screen.findByLabelText("Store Display Name")).toHaveValue(
      "AuraShades"
    );
    expect(screen.getAllByRole("tab")).toHaveLength(5);
    expect(screen.getByText(/By admin@example.com/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "GST & Invoices" }));
    expect(await screen.findByLabelText("GSTIN")).toBeInTheDocument();
    expect(screen.getByLabelText("Invoice Prefix")).toHaveValue("AS-INV-");

    fireEvent.click(screen.getByRole("tab", { name: "Shipping & COD" }));
    expect(await screen.findByLabelText("Pickup Pincode")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Re-translate to Hindi" })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "System / Integrations" }));
    expect(await screen.findByText("Razorpay · MOCK")).toBeInTheDocument();
    expect(screen.getByText("Shiprocket · LIVE")).toBeInTheDocument();
  });

  it("shows IST audit time, dirty state, and submits settings with PUT", async () => {
    fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
      Promise.resolve(
        response({
          settings: {
            ...DEFAULT_SETTINGS,
            ...(init?.method === "PUT" ? { supportPhone: "+919999999999" } : {}),
            updatedAt:
              init?.method === "PUT"
                ? "2025-01-01T00:30:00.000Z"
                : "2025-01-01T00:00:00.000Z",
            updatedBy: "admin@example.com",
          },
          integrations: { payments: "MOCK", shipping: "MOCK" },
        })
      )
    );
    render(<AdminSettingsPage />);

    await screen.findByLabelText("Store Display Name");
    const expectedAuditTime = new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date("2025-01-01T00:00:00.000Z"));
    expect(screen.getByText(new RegExp(`Last updated: ${expectedAuditTime}`))).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Support Phone / WhatsApp Number"), {
      target: { value: "+919999999999" },
    });
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Save Settings" })
      ).toBeEnabled();
    });
    fireEvent.submit(document.querySelector("form")!);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            url === "/api/v1/admin/settings" && init?.method === "PUT"
        )
      ).toBe(true);
    });
    expect(await screen.findByText("Settings saved.")).toBeInTheDocument();
    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();
  });
});
