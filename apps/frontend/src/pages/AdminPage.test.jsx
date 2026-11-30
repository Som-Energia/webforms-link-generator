import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  generateSendSignatureLink,
  generateSocialTariffLink,
  generateActivistSponsorLink,
  generateSponsorLink,
} from "../api/links";
import { version } from "../../package.json";
import { AdminPage, DEFAULT_FORM_URL, FORM_URL_ERROR } from "./AdminPage";
import { OWNER_NAME_STORAGE_KEY } from "../owner/owner";
import { LEAD_TAG_STORAGE_KEY } from "../campaign/leadTag";

const ISO_DATE = expect.stringMatching(
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
);

vi.mock("../api/links", () => ({
  generateSendSignatureLink: vi.fn(),
  generateSocialTariffLink: vi.fn(),
  generateActivistSponsorLink: vi.fn(),
  generateSponsorLink: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe("AdminPage", () => {
  it("generates activist sponsor links without fields and with selectable expiry", async () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    generateActivistSponsorLink.mockResolvedValue(
      `${DEFAULT_FORM_URL}&token=sponsor-token`,
    );
    render(<AdminPage />);

    const card = within(
      screen
        .getByRole("heading", { name: "Enllaç de sòcia activista" })
        .closest("article"),
    );
    expect(card.queryByLabelText("NIF")).toBeNull();
    expect(card.queryByLabelText("Núm. de sòcia")).toBeNull();

    expect(card.getByRole("radio", { name: "1 dia" }).checked).toBe(true);
    expect(card.getByRole("radio", { name: "7 dies" })).not.toBeNull();
    fireEvent.click(card.getByRole("radio", { name: "30 dies" }));
    const startedAt = Date.now();
    fireEvent.click(card.getByRole("button", { name: "Genera l'enllaç" }));

    await waitFor(() =>
      expect(generateActivistSponsorLink).toHaveBeenCalledWith("", ISO_DATE),
    );
    const expiresAt = Date.parse(generateActivistSponsorLink.mock.calls[0][1]);
    expect(expiresAt).toBeGreaterThanOrEqual(startedAt + 30 * 86400000);
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + 30 * 86400000);
    expect(await card.findByRole("link")).toHaveProperty(
      "href",
      `${DEFAULT_FORM_URL}&token=sponsor-token&owner=ada-lovelace&tt=sponsoredContract`,
    );
  });

  it("requires editable sponsor fields and generates a contract sponsor link", async () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    generateSponsorLink.mockResolvedValue(`${DEFAULT_FORM_URL}&token=custom-sponsor`);
    render(<AdminPage />);
    const card = within(screen.getByRole("heading", { name: "Apadrina un contracte" }).closest("article"));
    const vat = card.getByRole("textbox", { name: "NIF" });
    const code = card.getByRole("textbox", { name: "Núm. de sòcia" });
    const button = card.getByRole("button", { name: "Genera l'enllaç" });
    expect(vat.value).toBe("");
    expect(code.value).toBe("");
    expect(vat.required).toBe(true);
    expect(code.required).toBe(true);
    expect(button.disabled).toBe(true);
    fireEvent.change(vat, { target: { value: "custom-nif" } });
    expect(button.disabled).toBe(true);
    fireEvent.change(code, { target: { value: "   " } });
    expect(button.disabled).toBe(true);
    fireEvent.change(code, { target: { value: "custom-code" } });
    expect(button.disabled).toBe(false);
    expect(card.getByRole("radio", { name: "1 dia" }).checked).toBe(true);
    expect(card.getByRole("radio", { name: "7 dies" })).not.toBeNull();
    fireEvent.click(card.getByRole("radio", { name: "30 dies" }));
    fireEvent.click(button);
    await waitFor(() => expect(generateSponsorLink).toHaveBeenCalledWith("", ISO_DATE, "custom-nif", "custom-code"));
    expect(await card.findByRole("link")).toHaveProperty("href", `${DEFAULT_FORM_URL}&token=custom-sponsor&owner=ada-lovelace&tt=sponsoredContract`);
    fireEvent.change(vat, { target: { value: "" } });
    expect(button.disabled).toBe(true);
  });

  it("displays the frontend version", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    expect(screen.getByText(`v${version}`).tagName).toBe("DATA");
  });

  it("displays a personal link using the default form URL", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    const personalUrl = `${DEFAULT_FORM_URL}&owner=ada-lovelace`;
    const personalLink = screen.getByRole("link", { name: personalUrl });
    expect(personalLink.getAttribute("href")).toBe(personalUrl);
    expect(personalLink.getAttribute("target")).toBe("_blank");
    expect(personalLink.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("renders the owner toggle as a switch that is on by default", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    const ownerToggle = screen.getByRole("switch", {
      name: "Afegir el meu usuari",
    });
    expect(ownerToggle.checked).toBe(true);
    expect(screen.getByText("owner=ada-lovelace")).not.toBeNull();
  });

  it("validates the form URL while typing and disables generation when invalid", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    const formUrl = screen.getByLabelText(
      "URL del formulari de destí (opcional)",
    );
    fireEvent.change(formUrl, { target: { value: "https:/" } });
    expect(formUrl.getAttribute("aria-invalid")).toBe("false");

    fireEvent.change(formUrl, {
      target: { value: "http://forms.example.test" },
    });

    expect(formUrl.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(FORM_URL_ERROR)).not.toBeNull();
    expect(document.querySelector(".personal-link-section")?.textContent).toBe(
      "",
    );
    for (const button of screen.getAllByRole("button", {
      name: "Genera l'enllaç",
    })) {
      expect(button.disabled).toBe(true);
    }

    fireEvent.change(formUrl, {
      target: { value: "https://forms.example.test" },
    });

    expect(formUrl.getAttribute("aria-invalid")).toBe("false");
    expect(screen.queryByText(FORM_URL_ERROR)).toBeNull();
  });

  it("adds the https scheme on blur when it is missing", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    const formUrl = screen.getByLabelText(
      "URL del formulari de destí (opcional)",
    );
    fireEvent.change(formUrl, { target: { value: "forms.example.test/alta" } });
    fireEvent.blur(formUrl);

    expect(formUrl.value).toBe("https://forms.example.test/alta");
    expect(formUrl.getAttribute("aria-invalid")).toBe("false");
  });

  it("clears the form URL and restores the default form", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    const formUrl = screen.getByLabelText(
      "URL del formulari de destí (opcional)",
    );
    expect(screen.queryByRole("button", { name: "Esborra la URL" })).toBeNull();
    fireEvent.change(formUrl, {
      target: { value: "https://forms.example.test/alta" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Esborra la URL" }));

    expect(formUrl.value).toBe("");
    expect(document.activeElement).toBe(formUrl);
    expect(
      screen.getByRole("link", {
        name: `${DEFAULT_FORM_URL}&owner=ada-lovelace`,
      }),
    ).not.toBeNull();
  });

  it("hides the personal link and omits owner when the toggle is disabled", async () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    generateSocialTariffLink.mockResolvedValue(
      "https://forms.example.test/alta?token=jwt-token",
    );
    render(<AdminPage />);

    fireEvent.click(screen.getByLabelText("Afegir el meu usuari"));

    expect(
      screen.queryByRole("link", {
        name: `${DEFAULT_FORM_URL}&owner=ada-lovelace`,
      }),
    ).toBeNull();
    expect(document.querySelector(".personal-link-section")?.textContent).toBe(
      "",
    );
    const socialTariffCard = screen
      .getByRole("heading", { name: "Bo social" })
      .closest("article");
    fireEvent.click(
      within(socialTariffCard).getByRole("button", { name: "Genera l'enllaç" }),
    );

    await waitFor(() => {
      expect(generateSocialTariffLink).toHaveBeenCalledWith("", ISO_DATE);
    });
  });

  it("adds owner to generated links and updates it when the owner toggle changes", async () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    generateSocialTariffLink.mockResolvedValue(
      "https://forms.example.test/alta?token=social-token&uid=3300#step-2",
    );
    generateSendSignatureLink.mockResolvedValue(
      "https://forms.example.test/signatura?owner=stale-owner&token=signature-token&source=email#final",
    );
    render(<AdminPage />);

    const socialTariffCard = screen
      .getByRole("heading", { name: "Bo social" })
      .closest("article");
    const sendSignatureCard = screen
      .getByRole("heading", { name: "Enviament de signatura" })
      .closest("article");
    fireEvent.click(
      within(socialTariffCard).getByRole("button", { name: "Genera l'enllaç" }),
    );
    fireEvent.click(
      within(sendSignatureCard).getByRole("button", {
        name: "Genera l'enllaç",
      }),
    );

    const socialTariffWithOwner =
      "https://forms.example.test/alta?token=social-token&uid=3300&owner=ada-lovelace&tt=featureFlag#step-2";
    const sendSignatureWithOwner =
      "https://forms.example.test/signatura?owner=ada-lovelace&token=signature-token&source=email&tt=featureFlag#final";
    await screen.findByRole("link", { name: socialTariffWithOwner });
    await screen.findByRole("link", { name: sendSignatureWithOwner });

    fireEvent.click(screen.getByLabelText("Afegir el meu usuari"));

    await screen.findByRole("link", {
      name: "https://forms.example.test/alta?token=social-token&uid=3300&tt=featureFlag#step-2",
    });
    await screen.findByRole("link", {
      name: "https://forms.example.test/signatura?token=signature-token&source=email&tt=featureFlag#final",
    });

    fireEvent.click(screen.getByLabelText("Afegir el meu usuari"));

    expect(
      await screen.findByRole("link", {
        name: "https://forms.example.test/alta?token=social-token&uid=3300&tt=featureFlag&owner=ada-lovelace#step-2",
      }),
    ).not.toBeNull();
    expect(
      await screen.findByRole("link", {
        name: "https://forms.example.test/signatura?token=signature-token&source=email&tt=featureFlag&owner=ada-lovelace#final",
      }),
    ).not.toBeNull();
  });

  it("replaces owner while preserving custom query parameters and fragments", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    fireEvent.change(
      screen.getByLabelText("URL del formulari de destí (opcional)"),
      {
        target: {
          value:
            "https://forms.example.test/contractacio?form_type=enterprise&owner=old-owner&uid=3300#step-2",
        },
      },
    );

    expect(
      screen.getByRole("link", {
        name: "https://forms.example.test/contractacio?form_type=enterprise&owner=ada-lovelace&uid=3300#step-2",
      }),
    ).not.toBeNull();
  });

  it("updates the personal link when the owner is changed", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    fireEvent.click(
      screen.getByRole("button", { name: "Obre el menú de perfil" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Editar" }));
    fireEvent.change(screen.getByLabelText("Usuari ERP"), {
      target: { value: "Grace Hopper" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Desa el nom d'usuari" }),
    );

    expect(
      screen.getByRole("link", {
        name: `${DEFAULT_FORM_URL}&owner=grace-hopper`,
      }),
    ).not.toBeNull();
  });

  it("copies the personal link and confirms success", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    fireEvent.click(
      screen.getByRole("button", { name: "Copia l'enllaç personal" }),
    );

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        `${DEFAULT_FORM_URL}&owner=ada-lovelace`,
      );
    });
    expect(screen.getByText("Copiat").getAttribute("role")).toBe("status");
  });

  it("reports a failed personal link copy", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("Permission denied"));
    Object.assign(navigator, { clipboard: { writeText } });
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    fireEvent.click(
      screen.getByRole("button", { name: "Copia l'enllaç personal" }),
    );

    expect(
      await screen.findByText("No s'ha pogut copiar. Torna-ho a provar."),
    ).not.toBeNull();
    expect(
      screen
        .getByText("No s'ha pogut copiar. Torna-ho a provar.")
        .getAttribute("role"),
    ).toBe("status");
  });

  it("passes the populated custom form URL to the link generator", async () => {
    const formUrl =
      "https://www.somenergia.coop/es/formulario-contratacion-periodos?form_type=enterprise&uid=3300";
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    generateSocialTariffLink.mockResolvedValue(`${formUrl}&token=jwt-token`);

    render(<AdminPage />);

    const socialTariffCard = screen
      .getByRole("heading", { name: "Bo social" })
      .closest("article");
    expect(socialTariffCard).not.toBeNull();
    expect(
      within(socialTariffCard).getByText(
        "L'enllaç generat caduca al cap de 30 minuts.",
      ),
    ).not.toBeNull();

    fireEvent.change(
      screen.getByLabelText("URL del formulari de destí (opcional)"),
      {
        target: { value: formUrl },
      },
    );
    fireEvent.click(
      within(socialTariffCard).getByRole("button", { name: "Genera l'enllaç" }),
    );

    await waitFor(() => {
      expect(generateSocialTariffLink).toHaveBeenCalledWith(formUrl, ISO_DATE);
    });
    const generatedUrl = `${formUrl}&token=jwt-token&owner=ada-lovelace&tt=featureFlag`;
    const generatedLink = within(socialTariffCard).getByRole("link", {
      name: generatedUrl,
    });
    expect(generatedLink.getAttribute("href")).toBe(generatedUrl);
    expect(generatedLink.getAttribute("target")).toBe("_blank");
    expect(generatedLink.getAttribute("rel")).toBe("noopener noreferrer");
    fireEvent.click(
      within(socialTariffCard).getByRole("button", { name: "Copia l'enllaç" }),
    );
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(generatedUrl);
    });
  });

  it("renders the send signature generator and passes the custom form URL", async () => {
    const formUrl =
      "https://www.somenergia.coop/es/formulario-contratacion-periodos?form_type=enterprise&uid=3300";
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    generateSendSignatureLink.mockResolvedValue(`${formUrl}&token=jwt-token`);

    render(<AdminPage />);

    const sendSignatureCard = screen
      .getByRole("heading", { name: "Enviament de signatura" })
      .closest("article");
    expect(sendSignatureCard).not.toBeNull();
    expect(
      within(sendSignatureCard).getByText(/sendSignaturit/),
    ).not.toBeNull();

    fireEvent.change(
      screen.getByLabelText("URL del formulari de destí (opcional)"),
      {
        target: { value: formUrl },
      },
    );
    fireEvent.click(
      within(sendSignatureCard).getByRole("button", {
        name: "Genera l'enllaç",
      }),
    );

    await waitFor(() => {
      expect(generateSendSignatureLink).toHaveBeenCalledWith(formUrl, ISO_DATE);
    });
    const generatedUrl = `${formUrl}&token=jwt-token&owner=ada-lovelace&tt=featureFlag`;
    const generatedLink = within(sendSignatureCard).getByRole("link", {
      name: generatedUrl,
    });
    expect(generatedLink.getAttribute("href")).toBe(generatedUrl);
    expect(generatedLink.getAttribute("target")).toBe("_blank");
    expect(generatedLink.getAttribute("rel")).toBe("noopener noreferrer");
    fireEvent.click(
      within(sendSignatureCard).getByRole("button", { name: "Copia l'enllaç" }),
    );
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(generatedUrl);
    });
  });

  it("requires an owner name on first visit and persists a valid name", () => {
    render(<AdminPage />);

    expect(
      screen.getByRole("dialog", { name: "Identifica el teu enllaç" }),
    ).not.toBeNull();
    expect(
      screen.getByText(
        "El teu usuari d'ERP identificarà cada enllaç generat i es guardarà a la fitxa del lead per identificar contractes que venen d'ET.",
      ),
    ).not.toBeNull();
    fireEvent.change(screen.getByLabelText("Usuari ERP"), {
      target: { value: "Joan Àlex--Smith" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Desa el nom d'usuari" }),
    );

    expect(window.localStorage.getItem(OWNER_NAME_STORAGE_KEY)).toBe(
      "Joan Àlex--Smith",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("edits the profile name from the profile menu and rejects invalid values in Catalan", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    expect(screen.getByText("Ada Lovelace")).not.toBeNull();
    const profileMenuButton = screen.getByRole("button", {
      name: "Obre el menú de perfil",
    });
    fireEvent.click(profileMenuButton);
    expect(profileMenuButton.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(screen.getByRole("menuitem", { name: "Editar" }));
    fireEvent.change(screen.getByLabelText("Usuari ERP"), {
      target: { value: "---" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Desa el nom d'usuari" }),
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "L'usuari ERP és obligatori.",
    );
    expect(window.localStorage.getItem(OWNER_NAME_STORAGE_KEY)).toBe(
      "Ada Lovelace",
    );
  });

  it("cancels the profile edit when a name already exists", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    fireEvent.click(
      screen.getByRole("button", { name: "Obre el menú de perfil" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Editar" }));
    fireEvent.change(screen.getByLabelText("Usuari ERP"), {
      target: { value: "Grace Hopper" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel·la" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.localStorage.getItem(OWNER_NAME_STORAGE_KEY)).toBe(
      "Ada Lovelace",
    );
  });

  it("does not allow cancelling the first owner name prompt", () => {
    render(<AdminPage />);

    expect(screen.queryByRole("button", { name: "Cancel·la" })).toBeNull();
  });

  it("closes the profile menu when clicking outside", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    fireEvent.click(
      screen.getByRole("button", { name: "Obre el menú de perfil" }),
    );
    expect(screen.getByRole("menu")).not.toBeNull();
    fireEvent.pointerDown(document.body);

    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("adds the campaign lead_tag to the personal link exactly as typed", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    expect(screen.queryByLabelText("Etiqueta de campanya")).toBeNull();
    fireEvent.click(
      screen.getByRole("switch", { name: "Afegir etiqueta de campanya" }),
    );

    const leadTagInput = screen.getByLabelText("Etiqueta de campanya");
    expect(document.activeElement).toBe(leadTagInput);
    fireEvent.change(leadTagInput, { target: { value: " Fira Girona 2026 " } });

    expect(
      screen.getByRole("link", {
        name: `${DEFAULT_FORM_URL}&owner=ada-lovelace&lead_tag=Fira+Girona+2026`,
      }),
    ).not.toBeNull();
    expect(screen.getByText("lead_tag=Fira Girona 2026")).not.toBeNull();
  });

  it("shows a personal link with only lead_tag when the owner toggle is off", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    window.localStorage.setItem(
      LEAD_TAG_STORAGE_KEY,
      JSON.stringify({ isEnabled: true, tag: "campanya-tardor" }),
    );
    render(<AdminPage />);

    fireEvent.click(
      screen.getByRole("switch", { name: "Afegir el meu usuari" }),
    );

    expect(
      screen.getByRole("link", {
        name: `${DEFAULT_FORM_URL}&lead_tag=campanya-tardor`,
      }),
    ).not.toBeNull();
  });

  it("remembers the lead tag toggle and value between visits", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    const { unmount } = render(<AdminPage />);

    fireEvent.click(
      screen.getByRole("switch", { name: "Afegir etiqueta de campanya" }),
    );
    fireEvent.change(screen.getByLabelText("Etiqueta de campanya"), {
      target: { value: "campanya-tardor" },
    });
    unmount();
    render(<AdminPage />);

    expect(
      screen.getByRole("switch", { name: "Afegir etiqueta de campanya" })
        .checked,
    ).toBe(true);
    expect(screen.getByLabelText("Etiqueta de campanya").value).toBe(
      "campanya-tardor",
    );
  });

  it("adds and updates lead_tag on generated links", async () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    window.localStorage.setItem(
      LEAD_TAG_STORAGE_KEY,
      JSON.stringify({ isEnabled: true, tag: "campanya-tardor" }),
    );
    generateSocialTariffLink.mockResolvedValue(
      "https://forms.example.test/alta?token=jwt-token",
    );
    render(<AdminPage />);

    const socialTariffCard = screen
      .getByRole("heading", { name: "Bo social" })
      .closest("article");
    fireEvent.click(
      within(socialTariffCard).getByRole("button", { name: "Genera l'enllaç" }),
    );

    expect(generateSocialTariffLink).toHaveBeenCalledWith("", ISO_DATE);
    await within(socialTariffCard).findByRole("link", {
      name: "https://forms.example.test/alta?token=jwt-token&owner=ada-lovelace&lead_tag=campanya-tardor&tt=featureFlag",
    });

    fireEvent.click(
      screen.getByRole("switch", { name: "Afegir etiqueta de campanya" }),
    );

    expect(
      within(socialTariffCard).getByRole("link", {
        name: "https://forms.example.test/alta?token=jwt-token&owner=ada-lovelace&tt=featureFlag",
      }),
    ).not.toBeNull();
  });

  it("opens the help guide from the header and closes it with Escape", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    const helpButton = screen.getByRole("button", {
      name: "Ajuda: com funciona aquesta eina",
    });
    fireEvent.click(helpButton);

    const dialog = screen.getByRole("dialog", {
      name: "Com funciona el generador d'enllaços",
    });
    expect(
      within(dialog).getByRole("heading", {
        name: "Quin enllaç he de fer servir?",
      }),
    ).not.toBeNull();
    expect(
      within(dialog).getByRole("heading", {
        name: "Enllaç de sòcia activista",
      }),
    ).not.toBeNull();
    expect(
      within(dialog).getByText(/les dades d'apadrinament estan predefinides/)
        .textContent,
    ).toContain("1 dia, 7 dies o 30 dies");
    const sponsorHelp = within(dialog)
      .getByRole("heading", { name: "Apadrina un contracte" })
      .closest("article");
    expect(sponsorHelp.textContent).toContain("NIF i Núm. de sòcia");
    expect(sponsorHelp.textContent).toContain("Tots dos són obligatoris");
    expect(sponsorHelp.textContent).toContain("1 dia, 7 dies o 30 dies");
    expect(document.activeElement).toBe(
      within(dialog).getByRole("button", { name: "Tanca l'ajuda" }),
    );

    fireEvent.keyDown(dialog, { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(helpButton);
  });

  it("closes the help guide with its buttons", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    fireEvent.click(
      screen.getByRole("button", { name: "Ajuda: com funciona aquesta eina" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Entesos" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "Ajuda: com funciona aquesta eina" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Tanca l'ajuda" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("renders the existing logout action in the profile menu", () => {
    window.localStorage.setItem(OWNER_NAME_STORAGE_KEY, "Ada Lovelace");
    render(<AdminPage />);

    fireEvent.click(
      screen.getByRole("button", { name: "Obre el menú de perfil" }),
    );
    const logoutButton = screen.getByRole("menuitem", { name: "Sortir" });
    expect(logoutButton.closest("form")?.getAttribute("action")).toBe(
      "/auth/logout",
    );
    expect(logoutButton.closest("form")?.getAttribute("method")).toBe("POST");
  });
});
