import { render, screen } from "@testing-library/react";
import { Globe } from "lucide-react";
import { describe, expect, it } from "vitest";
import { PageHeader } from "../PageHeader";

describe("PageHeader", () => {
  it("renders a route title, description, and one primary action", () => {
    render(
      <PageHeader
        icon={Globe}
        title="Research lab"
        description="Run reproducible experiments against a stored strategy."
        actions={<button type="button">Start</button>}
      />,
    );

    const heading = screen.getByRole("heading", { level: 1, name: "Research lab" });
    expect(heading).toBeInTheDocument();
    expect(screen.getByText(/reproducible experiments/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start" })).toBeInTheDocument();
  });
});
