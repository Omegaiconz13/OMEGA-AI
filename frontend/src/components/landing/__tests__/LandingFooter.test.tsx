import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { LandingFooter } from "../LandingFooter";

describe("LandingFooter", () => {
  it("links to the Journal instead of the removed Pixel Office page", () => {
    render(
      <MemoryRouter>
        <LandingFooter />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Journal" })).toHaveAttribute("href", "/journal");
    expect(screen.queryByRole("link", { name: "Pixel Office" })).not.toBeInTheDocument();
  });
});
