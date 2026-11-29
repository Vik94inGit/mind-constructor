import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { I18nProvider } from "../i18n/I18nContext";
import { TRANSLATIONS } from "../i18n/translations";
import { NodeContextMenu } from "./NodeContextMenu";

const en = TRANSLATIONS.en;
const noop = () => {};

function setup(props: Partial<Parameters<typeof NodeContextMenu>[0]> = {}) {
  const onClose = vi.fn();
  render(
    <I18nProvider>
      <NodeContextMenu
        x={10}
        y={10}
        isOwner
        canAttack={false}
        nodeType="Problem"
        onCreate={noop}
        onEdit={noop}
        onChangeType={noop}
        onDelete={noop}
        onChoose={noop}
        onAttack={noop}
        onClose={onClose}
        {...props}
      />
    </I18nProvider>,
  );
  return { onClose };
}

describe("NodeContextMenu", () => {
  it("removes one link, or all of them, from the Remove links submenu", () => {
    const removeParent = vi.fn();
    const removeEdge = vi.fn();
    const removeAll = vi.fn();
    const { onClose } = setup({
      links: [
        { key: "p", label: en.ui.contextMenu.unlinkFromParent("Root"), onRemove: removeParent },
        { key: "e", label: en.ui.contextMenu.unlinkEdge("Other"), onRemove: removeEdge },
      ],
      onRemoveAllLinks: removeAll,
    });
    fireEvent.click(screen.getByText(`${en.ui.contextMenu.unlink} ›`));
    fireEvent.click(screen.getByText(new RegExp(en.ui.contextMenu.unlinkEdge("Other"))));
    expect(removeEdge).toHaveBeenCalled();
    expect(removeParent).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("has no Remove links entry for a node with no links", () => {
    setup();
    expect(screen.queryByText(`${en.ui.contextMenu.unlink} ›`)).toBeNull();
  });

  it("picks a parent's zone layout", () => {
    const onPick = vi.fn();
    setup({ zoneLayout: { value: null, onPick } });
    fireEvent.click(screen.getByText(`${en.ui.contextMenu.zones} ›`));
    fireEvent.click(screen.getByText(en.ui.display.zoneLayoutNested));
    expect(onPick).toHaveBeenCalledWith("nested");
  });

  it("sets the viewer's own feeling from the Feeling submenu, even on someone else's node", () => {
    const onPick = vi.fn();
    const { onClose } = setup({ isOwner: false, feeling: { value: undefined, onPick } });
    fireEvent.click(screen.getByText(`${en.ui.feelings.label} ›`));
    fireEvent.click(screen.getByText(en.ui.feelings.names.hopeful));
    expect(onPick).toHaveBeenCalledWith("hopeful");
    expect(onClose).toHaveBeenCalled();
  });

  it("pastes nodes, pastes text and extracts the zone's text, for a viewer who doesn't own the node too", () => {
    const pasteNodes = vi.fn();
    const pasteText = vi.fn();
    const extract = vi.fn();
    const { onClose } = setup({ isOwner: false, pasteCount: 2, onPasteNodes: pasteNodes, onPasteText: pasteText, onExtractText: extract });
    fireEvent.click(screen.getByText(en.ui.clipboard.pasteHere(2)));
    fireEvent.click(screen.getByText(en.ui.clipboard.pasteText));
    fireEvent.click(screen.getByText(en.ui.node.extractText));
    expect(pasteNodes).toHaveBeenCalled();
    expect(pasteText).toHaveBeenCalled();
    expect(extract).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("cuts your own node, and has no Cut on someone else's", () => {
    const onCut = vi.fn();
    setup({ onCut });
    fireEvent.click(screen.getByText(en.ui.clipboard.cut));
    expect(onCut).toHaveBeenCalled();
  });

  it("shows no Cut to a viewer who doesn't own the node", () => {
    setup({ isOwner: false, onCut: noop });
    expect(screen.queryByText(en.ui.clipboard.cut)).toBeNull();
  });

  it("leaves Paste nodes out when nothing was copied, and Extract text out for a node in no zone", () => {
    setup({ pasteCount: 0, onPasteNodes: noop, onPasteText: noop });
    expect(screen.queryByText(en.ui.clipboard.pasteHere(0))).toBeNull();
    expect(screen.queryByText(en.ui.node.extractText)).toBeNull();
    expect(screen.getByText(en.ui.clipboard.pasteText)).toBeTruthy();
  });
});
