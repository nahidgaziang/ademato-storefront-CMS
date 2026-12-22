// Payload ships these icon controls without a name. Staff see no tooltip and a screen
// reader announces only "button". Name them after they appear, without replacing them.
const names: Record<string, string> = {
  ".toolbar-popup__button-bold": "Bold",
  ".toolbar-popup__button-italic": "Italic",
  ".toolbar-popup__button-underline": "Underline",
  ".toolbar-popup__button-strikethrough": "Strikethrough",
  ".toolbar-popup__button-subscript": "Subscript",
  ".toolbar-popup__button-superscript": "Superscript",
  ".toolbar-popup__button-inlineCode": "Code",
  ".toolbar-popup__button-link": "Link",
  ".toolbar-popup__button-indentDecrease": "Decrease indent",
  ".toolbar-popup__button-indentIncrease": "Increase indent",
  ".ContentEditable__root": "Text editor",
  ".upload-relationship-details__edit": "Edit this image",
  ".upload-relationship-details__remove": "Remove this image",
  ".file-details__remove": "Remove file",
  ".copy-to-clipboard": "Copy address",
  ".doc-controls__popup .popup-button": "More actions",
  ".form-submit .popup-button": "Publishing options",
  ".clickable-arrow--left": "Previous page",
  ".clickable-arrow--right": "Next page",
  ".react-datepicker__input-container input": "Date and time",
  "thead .checkbox-input input": "Select all",
  "tbody .checkbox-input input": "Select this entry",
  ".clear-indicator": "Clear",
  ".nav__mobile-close": "Close menu",
}

function name() {
  for (const [selector, label] of Object.entries(names)) {
    for (const node of document.querySelectorAll(selector)) {
      if (node.getAttribute("aria-label")) continue
      node.setAttribute("aria-label", label)
      if (node.matches("button")) node.setAttribute("title", label)
      // The clear control takes keyboard focus, so it cannot stay hidden from readers.
      node.removeAttribute("aria-hidden")
    }
  }
  // The printed label points at the box around this input, so readers never hear it.
  for (const input of document.querySelectorAll(".rs__input:not([aria-label])")) {
    const field = input.closest(".field-type, .payload-settings__language")
    const label = field?.querySelector(".field-label")?.firstChild?.textContent?.trim()
    if (label) input.setAttribute("aria-label", label)
  }
  // The list itself opens from its text box. This arrow is for the pointer only.
  for (const arrow of document.querySelectorAll(".dropdown-indicator[aria-hidden]"))
    arrow.setAttribute("tabindex", "-1")
}

export function nameControls() {
  let frame = requestAnimationFrame(name)
  const observer = new MutationObserver(() => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(name)
  })
  observer.observe(document.body, { childList: true, subtree: true })
  return () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
  }
}
