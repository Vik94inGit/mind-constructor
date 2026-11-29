import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { HistoryTab } from "./HistoryTab";
import { I18nProvider } from "../../i18n/I18nContext";

function renderTab(showAttacks?: boolean) {
  return render(
    <I18nProvider>
      <HistoryTab history={[]} connections={<p>Hangs from the root</p>} showAttacks={showAttacks} />
    </I18nProvider>,
  );
}

describe("HistoryTab (Connections)", () => {
  it("says there are no attacks yet in a Discussion map", () => {
    renderTab(true);
    expect(screen.getByText("Hangs from the root")).toBeTruthy();
    expect(screen.getByText("No attacks yet.")).toBeTruthy();
  });

  it("says nothing about attacks in a Personal map", () => {
    renderTab(false);
    expect(screen.getByText("Hangs from the root")).toBeTruthy();
    expect(screen.queryByText("No attacks yet.")).toBeNull();
  });
});
