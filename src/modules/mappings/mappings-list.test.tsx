// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { MemoryRouter } from "react-router";

const api = vi.hoisted(() => ({
  getMappings: vi.fn(async () => ({ "alice@example.com": [{ type: "Alias", mapping: "al@example.com" }] })),
  createAddressMapping: vi.fn(async () => undefined),
  createDomainMapping: vi.fn(),
  createRegexMapping: vi.fn(),
  deleteAddressMapping: vi.fn(),
  deleteAliasMapping: vi.fn(),
  deleteForwardMapping: vi.fn(),
  deleteGroupMapping: vi.fn(),
  deleteDomainMapping: vi.fn(),
  deleteDomainAliasMapping: vi.fn(),
  deleteRegexMapping: vi.fn(),
}));
vi.mock("./api-client", () => api);
const accounts = vi.hoisted(() => new Set<string>());
vi.mock("@/hooks/use-check-user-exists", () => ({
  useCheckUserExists: (value: string) => (!value.trim() ? "idle" : accounts.has(value.trim()) ? "exists" : "not_found"),
}));
vi.mock("@/lib/proxy-resolver-context", () => ({ useIsAllowed: () => true }));
const confirmFn = vi.hoisted(() => vi.fn<(options: Record<string, unknown>) => Promise<boolean>>(async () => false));
vi.mock("@/hooks/use-confirm", () => ({ useConfirm: () => confirmFn }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

import MappingsList from "./mappings-list";

afterEach(() => {
  cleanup();
  confirmFn.mockClear();
});

describe("mappings list: one toolbar line", () => {
  it("puts the search and one Add button on one line, the kind chosen in the modal", async () => {
    render(<MemoryRouter><MappingsList /></MemoryRouter>);
    await screen.findByText("alice@example.com");
    const toolbar = screen.getByPlaceholderText("mappings.searchPlaceholder").closest("[data-list-toolbar]")!;
    const add = screen.getByRole("button", { name: "mappings.addTitle" });
    expect(toolbar.contains(add)).toBe(true);

    fireEvent.click(add);
    expect(Array.from((screen.getByLabelText("mappings.type") as HTMLSelectElement).options).map((o) => o.value)).toEqual(["address", "regex", "domain"]);
    fireEvent.change(screen.getByLabelText("mappings.source"), { target: { value: "a@example.com" } });
    fireEvent.change(screen.getByLabelText("mappings.destination"), { target: { value: "b@example.com" } });
    fireEvent.submit(screen.getByLabelText("mappings.source").closest("form")!);

    await vi.waitFor(() => expect(api.createAddressMapping).toHaveBeenCalledWith("a@example.com", "b@example.com"));
  });
});

describe("mappings list: a forward kept as a copy", () => {
  it("names the forward of an address to itself as a kept copy", async () => {
    api.getMappings.mockResolvedValueOnce({
      "bob@example.com": [{ type: "Forward", mapping: "bob@example.com" }, { type: "Forward", mapping: "emma@example.com" }],
    } as never);
    render(<MemoryRouter><MappingsList /></MemoryRouter>);

    expect(await screen.findByText("mappings.forwardCopyKept")).not.toBeNull();
    expect(screen.getAllByText("Forward")).toHaveLength(1);
  });

  it("finds a kept copy by the type its row reads", async () => {
    api.getMappings.mockResolvedValueOnce({
      "bob@example.com": [{ type: "Forward", mapping: "bob@example.com" }, { type: "Forward", mapping: "emma@example.com" }],
    } as never);
    render(<MemoryRouter><MappingsList /></MemoryRouter>);
    await screen.findByText("mappings.forwardCopyKept");

    fireEvent.change(screen.getByPlaceholderText("mappings.searchPlaceholder"), { target: { value: "CopyKept" } });

    expect(screen.getByText("mappings.forwardCopyKept")).not.toBeNull();
    expect(screen.queryByText("Forward")).toBeNull();
  });
});

describe("mappings list: an address mapping checks its addresses", () => {
  const openAddressDialog = async () => {
    render(<MemoryRouter><MappingsList /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "mappings.addTitle" }));
  };
  const typeAddresses = (source: string, destination: string) => {
    fireEvent.change(screen.getByLabelText("mappings.source"), { target: { value: source } });
    fireEvent.change(screen.getByLabelText("mappings.destination"), { target: { value: destination } });
  };

  it("refuses a source that is an existing account, naming where its mail would go", async () => {
    accounts.add("charlotte@example.com");
    await openAddressDialog();
    typeAddresses("charlotte@example.com", "bob@example.com");

    expect(screen.getByRole("alert").textContent).toBe("common.sourceIsAccount");
    expect((screen.getByRole("button", { name: "common.create" }) as HTMLButtonElement).disabled).toBe(true);
    accounts.clear();
  });

  it("tells whether the destination is a local account, without blocking", async () => {
    accounts.add("bob@example.com");
    await openAddressDialog();
    typeAddresses("qa.map@example.com", "bob@example.com");
    expect(screen.getByText("common.userExists")).not.toBeNull();

    typeAddresses("qa.map@example.com", "someone@external.test");
    expect(screen.getByText("mappings.destinationExternal")).not.toBeNull();
    expect((screen.getByRole("button", { name: "common.create" }) as HTMLButtonElement).disabled).toBe(false);
    accounts.clear();
  });
});

describe("mappings list: a regex mapping checks its source against the accounts", () => {
  const openRegexDialog = async () => {
    render(<MemoryRouter><MappingsList /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "mappings.addTitle" }));
    fireEvent.change(screen.getByLabelText("mappings.type"), { target: { value: "regex" } });
  };
  const typeMapping = (source: string, mapping: string) => {
    fireEvent.change(screen.getByLabelText("mappings.source"), { target: { value: source } });
    fireEvent.change(screen.getByLabelText("mappings.destination"), { target: { value: mapping } });
  };
  const createButton = () => screen.getByRole("button", { name: "common.create" }) as HTMLButtonElement;

  afterEach(() => accounts.clear());

  it("refuses a source that is an existing account, its mail would be rewritten", async () => {
    accounts.add("bob@example.com");
    await openRegexDialog();
    typeMapping("bob@example.com", ".*@example.com:alice@example.com");

    expect(screen.getByRole("alert").textContent).toBe("common.sourceIsAccountRegex");
    expect(createButton().disabled).toBe(true);
  });

  it("accepts a source that is not an account", async () => {
    await openRegexDialog();
    typeMapping("qa@example.com", ".*@example.com:alice@example.com");

    expect(screen.queryByRole("alert")).toBeNull();
    expect(createButton().disabled).toBe(false);
  });

  it("does not check the destination, a pattern rather than an address", async () => {
    accounts.add("alice@example.com");
    await openRegexDialog();
    typeMapping("qa@example.com", "alice@example.com");

    expect(screen.queryByText("common.userExists")).toBeNull();
  });
});

describe("mappings list: a new regex mapping and the limits of RE2", () => {
  const BRACES_MAPPING = "(.*)@a.org:${1}@b.org";
  const openRegexDialog = async () => {
    render(<MemoryRouter><MappingsList /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "mappings.addTitle" }));
    fireEvent.change(screen.getByLabelText("mappings.type"), { target: { value: "regex" } });
  };
  const typeMapping = (mapping: string) => {
    fireEvent.change(screen.getByLabelText("mappings.source"), { target: { value: "qa@a.org" } });
    fireEvent.change(screen.getByLabelText("mappings.destination"), { target: { value: mapping } });
  };
  const submit = () => fireEvent.submit(screen.getByLabelText("mappings.source").closest("form")!);

  afterEach(() => {
    api.createRegexMapping.mockReset();
  });

  it("explains the limits under the type select", async () => {
    await openRegexDialog();
    expect(screen.getByText("mappings.typeHint.regex")).not.toBeNull();
  });

  it("warns about braces while typing, without blocking the submission", async () => {
    await openRegexDialog();
    typeMapping(BRACES_MAPPING);

    expect(screen.getByRole("status").textContent).toBe("mappings.regexLimits.refused mappings.regexLimits.braces");
    expect((screen.getByRole("button", { name: "common.create" }) as HTMLButtonElement).disabled).toBe(false);

    submit();
    await vi.waitFor(() => expect(api.createRegexMapping).toHaveBeenCalledWith("qa@a.org", BRACES_MAPPING));
  });

  it("does not warn about a mapping within the limits", async () => {
    await openRegexDialog();
    typeMapping("qa.*@a.org:bob@b.org");
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("does not check the limits of another kind of mapping", async () => {
    render(<MemoryRouter><MappingsList /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "mappings.addTitle" }));
    typeMapping(BRACES_MAPPING);
    expect(screen.queryByText(/mappings\.regexLimits/)).toBeNull();
  });

  it("keeps the dialog open with the typed values and shows the message of a refusal", async () => {
    api.createRegexMapping.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 400, data: { statusCode: 400, type: "InvalidArgument", message: `Invalid regex: ${BRACES_MAPPING}` } },
      message: "Request failed with status code 400",
    });
    await openRegexDialog();
    typeMapping(BRACES_MAPPING);
    submit();

    expect((await screen.findByRole("alert")).textContent).toContain(`Invalid regex: ${BRACES_MAPPING}`);
    expect((screen.getByLabelText("mappings.destination") as HTMLInputElement).value).toBe(BRACES_MAPPING);
    expect((screen.getByLabelText("mappings.source") as HTMLInputElement).value).toBe("qa@a.org");
  });
});

describe("mappings list: a stored regex mapping beyond the limits of RE2", () => {
  const STORED_MAPPING = "(.*)@a.org:${1}@b.org";
  const renderStored = async () => {
    api.getMappings.mockResolvedValueOnce({
      "stored@a.org": [{ type: "Regex", mapping: STORED_MAPPING }],
      "safe@a.org": [{ type: "Regex", mapping: "qa.*@a.org:bob@b.org" }],
      "forward@a.org": [{ type: "Forward", mapping: "{odd}@a.org" }],
    } as never);
    render(<MemoryRouter><MappingsList /></MemoryRouter>);
    await screen.findByText("stored@a.org");
  };

  afterEach(() => {
    api.deleteRegexMapping.mockReset();
  });

  it("flags it, and only it", async () => {
    await renderStored();
    const flagged = screen.getAllByText(/mappings\.regexLimits\.notApplied/);
    expect(flagged).toHaveLength(1);
    expect(flagged[0].textContent).toBe("mappings.regexLimits.notApplied mappings.regexLimits.braces");
    expect(flagged[0].closest("tr")!.textContent).toContain("stored@a.org");
  });

  it("can still be deleted", async () => {
    await renderStored();
    confirmFn.mockResolvedValueOnce(true);
    const flaggedRow = screen.getByText(/mappings\.regexLimits\.notApplied/).closest("tr")!;
    fireEvent.click(within(flaggedRow).getByRole("button", { name: "mappings.removeNamed" }));
    await vi.waitFor(() => expect(api.deleteRegexMapping).toHaveBeenCalledWith("stored@a.org", STORED_MAPPING));
  });
});

describe("mappings list: deleting the mappings a search found", () => {
  const seeded = {
    "alice.alias@example.com": [{ type: "Alias", mapping: "alice@example.com" }],
    "brian@example.com": [{ type: "Forward", mapping: "charlotte@example.com" }],
    "qa.p1@example.com": [{ type: "Address", mapping: "bob@example.com" }],
    "qa.p2@example.com": [{ type: "Address", mapping: "bob@example.com" }],
    "qa.p3@example.com": [{ type: "Address", mapping: "bob@example.com" }],
  };
  const renderSeeded = async () => {
    api.getMappings.mockResolvedValue(seeded as never);
    render(<MemoryRouter><MappingsList /></MemoryRouter>);
    await screen.findByText("alice.alias@example.com");
  };
  const search = (value: string) =>
    fireEvent.change(screen.getByPlaceholderText("mappings.searchPlaceholder"), { target: { value } });
  const bulkButton = () => screen.queryByRole("button", { name: /mappings\.removeMatching/ });

  afterEach(() => {
    api.getMappings.mockReset();
    api.getMappings.mockResolvedValue({ "alice@example.com": [{ type: "Alias", mapping: "al@example.com" }] } as never);
    api.deleteAddressMapping.mockReset();
  });

  it("offers no bulk deletion on the unfiltered list", async () => {
    await renderSeeded();
    expect(bulkButton()).toBeNull();
  });

  it("offers it after a search, beside the total and not in the toolbar", async () => {
    await renderSeeded();
    search("qa.p");
    const button = bulkButton()!;
    expect(button).not.toBeNull();
    const toolbar = screen.getByPlaceholderText("mappings.searchPlaceholder").closest("[data-list-toolbar]")!;
    expect(toolbar.contains(button)).toBe(false);
    expect(button.parentElement!.textContent).toContain("common.totalOnly");
  });

  it("offers nothing when the search finds no mapping", async () => {
    await renderSeeded();
    search("nothing-matches");
    expect(bulkButton()).toBeNull();
  });

  it("asks to type the count, lists the rows, deletes only them and clears the search", async () => {
    await renderSeeded();
    confirmFn.mockResolvedValueOnce(true);
    search("qa.p");
    fireEvent.click(bulkButton()!);

    await vi.waitFor(() => expect(confirmFn).toHaveBeenCalled());
    const options = confirmFn.mock.calls[0][0];
    expect(options.typeToConfirm).toBe("3");
    expect(options.destructive).toBe(true);
    await vi.waitFor(() => expect(api.deleteAddressMapping).toHaveBeenCalledTimes(3));
    expect(api.deleteAddressMapping.mock.calls.map((c) => (c as unknown[])[0])).toEqual([
      "qa.p1@example.com", "qa.p2@example.com", "qa.p3@example.com",
    ]);
    expect(api.deleteAliasMapping).not.toHaveBeenCalled();
    expect(api.deleteForwardMapping).not.toHaveBeenCalled();
    await vi.waitFor(() =>
      expect((screen.getByPlaceholderText("mappings.searchPlaceholder") as HTMLInputElement).value).toBe(""));
  });

  it("deletes nothing when the dialog is cancelled", async () => {
    await renderSeeded();
    search("qa.p");
    fireEvent.click(bulkButton()!);
    await vi.waitFor(() => expect(confirmFn).toHaveBeenCalled());
    expect(api.deleteAddressMapping).not.toHaveBeenCalled();
  });
});

describe("mappings list: a domain mapping to itself", () => {
  const openDomainDialog = async () => {
    render(<MemoryRouter><MappingsList /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "mappings.addTitle" }));
    fireEvent.change(screen.getByLabelText("mappings.type"), { target: { value: "domain" } });
  };
  const typeDomains = (source: string, destination: string) => {
    fireEvent.change(screen.getByLabelText("mappings.source"), { target: { value: source } });
    fireEvent.change(screen.getByLabelText("mappings.destination"), { target: { value: destination } });
  };
  const submit = () => fireEvent.submit(screen.getByLabelText("mappings.source").closest("form")!);
  const createButton = () => screen.getByRole("button", { name: "common.create" }) as HTMLButtonElement;
  const fieldValue = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
  const webAdminError = (message: string) =>
    new AxiosError("Request failed with status code 400", "ERR_BAD_REQUEST", undefined, undefined, {
      status: 400,
      statusText: "Bad Request",
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { statusCode: 400, type: "InvalidArgument", message },
    });

  afterEach(() => api.createDomainMapping.mockReset());

  it("refuses it before sending, case and spaces ignored, the typed values kept", async () => {
    await openDomainDialog();
    typeDomains(" Example.com ", "example.COM");

    expect(screen.getByRole("alert").textContent).toBe("mappings.domainSelfMapping");
    expect(createButton().disabled).toBe(true);
    submit();

    expect(api.createDomainMapping).not.toHaveBeenCalled();
    expect(fieldValue("mappings.source")).toBe(" Example.com ");
    expect(fieldValue("mappings.destination")).toBe("example.COM");
  });

  it("accepts two different domains", async () => {
    api.createDomainMapping.mockResolvedValueOnce(undefined);
    await openDomainDialog();
    typeDomains("example.com", "other.com");

    expect(screen.queryByText("mappings.domainSelfMapping")).toBeNull();
    expect(createButton().disabled).toBe(false);
    submit();

    await vi.waitFor(() => expect(api.createDomainMapping).toHaveBeenCalledWith("example.com", "other.com"));
  });

  it("keeps the dialog open with the server message when WebAdmin answers 400", async () => {
    api.createDomainMapping.mockRejectedValueOnce(webAdminError("Source and destination domain can't be the same!"));
    await openDomainDialog();
    typeDomains("example.com", "other.com");
    submit();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("common.serverMessage");
    expect(alert.textContent).toContain("Source and destination domain can't be the same!");
    expect(fieldValue("mappings.source")).toBe("example.com");
    expect(fieldValue("mappings.destination")).toBe("other.com");
  });
});

describe("mappings list: removing a domain alias or a domain mapping", () => {
  const seeded = {
    "example.org": [{ type: "DomainAlias", mapping: "example.com" }],
    "old.example": [{ type: "Domain", mapping: "example.com" }],
  };

  afterEach(() => {
    api.deleteDomainMapping.mockReset();
    api.deleteDomainAliasMapping.mockReset();
  });

  const removeRow = async (source: string) => {
    api.getMappings.mockResolvedValue(seeded as never);
    render(<MemoryRouter><MappingsList /></MemoryRouter>);
    const row = (await screen.findByText(source)).closest("tr")!;
    confirmFn.mockResolvedValueOnce(true);
    fireEvent.click(within(row).getByRole("button", { name: "mappings.removeNamed" }));
  };

  it("removes a domain alias from the domain it points to", async () => {
    await removeRow("example.org");
    await vi.waitFor(() => expect(api.deleteDomainAliasMapping).toHaveBeenCalledWith("example.org", "example.com"));
    expect(api.deleteDomainMapping).not.toHaveBeenCalled();
  });

  it("removes a domain mapping through the domain mappings route", async () => {
    await removeRow("old.example");
    await vi.waitFor(() => expect(api.deleteDomainMapping).toHaveBeenCalledWith("old.example", "example.com"));
    expect(api.deleteDomainAliasMapping).not.toHaveBeenCalled();
  });
});

describe("mappings list: removing the last forward of a source that keeps a copy", () => {
  const DAVID = "david@example.com";
  const EMMA = "emma@example.com";
  const forwards = (...targets: string[]) => ({ [DAVID]: targets.map((mapping) => ({ type: "Forward", mapping })) });

  afterEach(() => {
    api.getMappings.mockReset();
    api.getMappings.mockResolvedValue({ "alice@example.com": [{ type: "Alias", mapping: "al@example.com" }] } as never);
    api.deleteForwardMapping.mockReset();
  });

  const removeForwardTo = async (destination: string, seeded: Record<string, unknown>) => {
    api.getMappings.mockResolvedValue(seeded as never);
    render(<MemoryRouter><MappingsList /></MemoryRouter>);
    const row = (await screen.findByText(destination)).closest("tr")!;
    confirmFn.mockResolvedValueOnce(true);
    fireEvent.click(within(row).getByRole("button", { name: "mappings.removeNamed" }));
    await vi.waitFor(() => expect(confirmFn).toHaveBeenCalled());
  };

  const searchAndDeleteMatching = async (seeded: Record<string, unknown>, value: string) => {
    api.getMappings.mockResolvedValue(seeded as never);
    render(<MemoryRouter><MappingsList /></MemoryRouter>);
    await screen.findByText(EMMA);
    confirmFn.mockResolvedValueOnce(true);
    fireEvent.change(screen.getByPlaceholderText("mappings.searchPlaceholder"), { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: /mappings\.removeMatching/ }));
    await vi.waitFor(() => expect(confirmFn).toHaveBeenCalled());
  };

  it("removes the kept copy too, after the forward, and says so", async () => {
    await removeForwardTo(EMMA, forwards(DAVID, EMMA));

    expect(confirmFn.mock.calls[0][0].consequence).toBe("mappings.removeLastForwardConsequence");
    await vi.waitFor(() => expect(api.deleteForwardMapping).toHaveBeenCalledTimes(2));
    expect(api.deleteForwardMapping.mock.calls).toEqual([[DAVID, EMMA], [DAVID, DAVID]]);
  });

  it("keeps the copy while another forward remains", async () => {
    await removeForwardTo(EMMA, forwards(DAVID, EMMA, "fred@example.com"));

    expect(confirmFn.mock.calls[0][0].consequence).toBeUndefined();
    await vi.waitFor(() => expect(api.deleteForwardMapping).toHaveBeenCalledWith(DAVID, EMMA));
    expect(api.deleteForwardMapping).toHaveBeenCalledTimes(1);
  });

  it("lists and removes the kept copy with the matching forwards of a bulk deletion", async () => {
    await searchAndDeleteMatching(forwards(DAVID, EMMA), "emma");

    expect(confirmFn.mock.calls[0][0].typeToConfirm).toBe("2");
    await vi.waitFor(() => expect(api.deleteForwardMapping).toHaveBeenCalledTimes(2));
    expect(api.deleteForwardMapping.mock.calls).toEqual([[DAVID, EMMA], [DAVID, DAVID]]);
  });

  it("keeps the copy when its forward could not be removed in a bulk deletion", async () => {
    api.deleteForwardMapping.mockRejectedValueOnce(new Error("refused"));
    await searchAndDeleteMatching(forwards(DAVID, EMMA), "emma");

    await vi.waitFor(() => expect(api.getMappings).toHaveBeenCalledTimes(2));
    expect(api.deleteForwardMapping.mock.calls).toEqual([[DAVID, EMMA]]);
  });
});
