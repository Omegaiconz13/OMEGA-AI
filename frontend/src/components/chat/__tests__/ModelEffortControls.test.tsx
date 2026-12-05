import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getLLMSettings: vi.fn(),
  updateLLMSettings: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  api: {
    getLLMSettings: (...args: unknown[]) => mocks.getLLMSettings(...args),
    updateLLMSettings: (...args: unknown[]) => mocks.updateLLMSettings(...args),
  },
}));

import { ModelEffortControls } from "../ModelEffortControls";

const SETTINGS = {
  provider: "openai",
  model_name: "gpt-x",
  base_url: "https://api.openai.com/v1",
  api_key_configured: true,
  temperature: 0.7,
  timeout_seconds: 120,
  max_retries: 2,
  reasoning_effort: "medium",
  sse_timeout_seconds: 90,
  env_path: "/tmp/env",
  providers: [
    {
      name: "openai",
      label: "OpenAI",
      base_url_env: "OPENAI_BASE_URL",
      default_model: "gpt-x",
      default_base_url: "https://api.openai.com/v1",
      api_key_required: true,
      model_options: ["gpt-x", "gpt-y", "gpt-mini"],
      reasoning_efforts: ["low", "medium", "high"],
    },
  ],
};

beforeEach(() => {
  mocks.getLLMSettings.mockResolvedValue(SETTINGS);
  mocks.updateLLMSettings.mockReset();
});

describe("ModelEffortControls", () => {
  it("shows the saved model and effort as chips", async () => {
    render(<ModelEffortControls />);
    expect(await screen.findByText("gpt-x")).toBeInTheDocument();
    expect(screen.getByText("Medium")).toBeInTheDocument();
  });

  it("patches the saved settings when a model is picked", async () => {
    mocks.updateLLMSettings.mockImplementation(async (patch) => ({ ...SETTINGS, ...patch }));
    render(<ModelEffortControls />);
    fireEvent.click(await screen.findByRole("button", { name: "Model" }));
    fireEvent.click(screen.getByRole("option", { name: /gpt-mini/ }));
    await waitFor(() => expect(mocks.updateLLMSettings).toHaveBeenCalledWith(
      expect.objectContaining({ model_name: "gpt-mini", provider: "openai" }),
    ));
    expect(await screen.findByText("gpt-mini")).toBeInTheDocument();
  });

  it("lets the effort drop back to the provider default", async () => {
    mocks.updateLLMSettings.mockImplementation(async (patch) => ({ ...SETTINGS, ...patch }));
    render(<ModelEffortControls />);
    fireEvent.click(await screen.findByRole("button", { name: "Reasoning Effort" }));
    fireEvent.click(screen.getByRole("option", { name: "Provider default" }));
    await waitFor(() => expect(mocks.updateLLMSettings).toHaveBeenCalledWith(
      expect.objectContaining({ reasoning_effort: "" }),
    ));
  });

  it("shows the runtime override instead of the saved defaults", async () => {
    render(
      <ModelEffortControls
        runtimeProvider="openai"
        runtimeModel="gpt-y"
        runtimeReasoningEffort="high"
      />,
    );
    expect(await screen.findByText("gpt-y")).toBeInTheDocument();
    expect(screen.getByText("High")).toBeInTheDocument();
  });
});
