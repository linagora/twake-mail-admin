// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ConfirmTaskContent from "./confirm-task-content";
import { ConfirmProvider } from "@/components/custom/confirm-provider";
import { useConfirm } from "@/hooks/use-confirm";
import { TaskParam } from "../types";
import en from "@/i18n/locales/en.json";
import fr from "@/i18n/locales/fr.json";

const COMMAND = "curl -XPOST /users/bob@example.com/data";

function renderWith(params: TaskParam[]) {
  const values: Record<string, string | boolean> = {};
  render(
    <ConfirmTaskContent
      message="message"
      command={COMMAND}
      params={params}
      getParamValues={(key, value) => { values[key] = value; }}
    />
  );
  return values;
}

const preview = () => screen.getByText(/curl -XPOST/).textContent;

afterEach(cleanup);

describe("ConfirmTaskContent: duration parameters", () => {
  it("prefills the duration field with its default value and reflects it in the preview", () => {
    const values = renderWith([
      { key: "tiering", defaultValue: "30d", type: "duration" },
      { key: "messagesPerSecond", defaultValue: "50", type: "input" },
    ]);

    expect(screen.getByRole("spinbutton")).toHaveProperty("value", "30");
    expect(preview()).toContain(`${COMMAND}?tiering=30d&messagesPerSecond=50`);
    expect(values.tiering).toBe("30d");
  });

  it("keeps the unit of the default value", () => {
    const values = renderWith([{ key: "tiering", defaultValue: "2w", type: "duration" }]);

    expect(screen.getByRole("spinbutton")).toHaveProperty("value", "2");
    expect(values.tiering).toBe("2w");
  });

  it("drops the duration from the preview once the field is cleared", () => {
    const values = renderWith([{ key: "tiering", defaultValue: "30d", type: "duration" }]);

    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "" } });

    expect(preview()).not.toContain("tiering");
    expect(values.tiering).toBe("");
  });

  it("leaves the field empty without a default value", () => {
    const values = renderWith([{ key: "createdBefore", defaultValue: "", type: "duration" }]);

    expect(screen.getByRole("spinbutton")).toHaveProperty("value", "");
    expect(preview()).not.toContain("createdBefore");
    expect(values.createdBefore).toBe("");
  });
});

describe("ConfirmTaskContent: quoted commands", () => {
  it("appends parameters inside the closing quote of the URL", () => {
    render(
      <ConfirmTaskContent
        message="message"
        command="curl -XPATCH '/mailRepositories/var%2Fmail%2Ferror/mails/key-1?action=reprocess'"
        params={[{ key: "queue", defaultValue: "spool", type: "input" }]}
        getParamValues={() => {}}
      />
    );

    expect(screen.getByText(/curl -XPATCH/).textContent).toContain(
      "curl -XPATCH '/mailRepositories/var%2Fmail%2Ferror/mails/key-1?action=reprocess&queue=spool'"
    );
  });
});

describe("ConfirmTaskContent: parameters already present in the command", () => {
  function renderCommand(command: string) {
    render(
      <ConfirmTaskContent
        message="message"
        command={command}
        params={[{ key: "eventsPerSecond", defaultValue: "100", type: "input" }]}
        getParamValues={() => {}}
      />
    );
  }

  const typeRate = (value: string) =>
    fireEvent.change(screen.getByRole("textbox"), { target: { value } });

  it("overrides the value of the base command", () => {
    renderCommand("curl -XPOST /calendars?task=scheduleAlarms&eventsPerSecond=100");

    typeRate("9");

    expect(preview()).toMatch(/curl -XPOST \/calendars\?task=scheduleAlarms&eventsPerSecond=9$/);
  });

  it("removes the parameter of the base command once the field is cleared", () => {
    renderCommand("curl -XPOST /calendars?task=scheduleAlarms&eventsPerSecond=100");

    typeRate("");

    expect(preview()).toMatch(/curl -XPOST \/calendars\?task=scheduleAlarms$/);
  });

  it("keeps the following parameters when removing the first one", () => {
    renderCommand("curl -XPOST '/calendars?eventsPerSecond=100&task=scheduleAlarms'");

    typeRate("");

    expect(preview()).toMatch(/curl -XPOST '\/calendars\?task=scheduleAlarms'$/);
  });
});

describe("ConfirmTaskContent: no parameter", () => {
  it("shows the message directly followed by the command, without a stray 0", () => {
    const { container } = render(<ConfirmTaskContent message={<p>message</p>} command={COMMAND} params={[]} />);

    // The label carries its own colon, so that the locale places it
    expect(container.textContent).toBe(`messageconfirmTask.commandLabel ${COMMAND}`);
  });
});

describe("ConfirmTaskContent: the command label colon", () => {
  it("lets French put a space before the colon", () => {
    expect(fr.confirmTask.commandLabel).toBe("Commande :");
  });

  it("keeps the colon right after the English label", () => {
    expect(en.confirmTask.commandLabel).toBe("Command:");
  });
});

describe("ConfirmTaskContent: boxes ticked by default", () => {
  it("previews an unticked box as false", () => {
    renderWith([{ key: "consume", defaultValue: true, type: "checkbox" }]);
    expect(preview()).not.toContain("consume=false");

    fireEvent.click(screen.getByRole("checkbox"));

    expect(preview()).toContain(`${COMMAND}?consume=false`);
  });
});

describe("ConfirmTaskContent: flags", () => {
  it("previews a ticked flag bare, as WebAdmin reads it by presence", () => {
    renderWith([{ key: "force", defaultValue: false, type: "checkbox", flag: true }]);
    expect(preview()).not.toContain("force");

    fireEvent.click(screen.getByRole("checkbox"));
    expect(preview()).toContain(`${COMMAND}?force`);
    expect(preview()).not.toContain("force=");

    fireEvent.click(screen.getByRole("checkbox"));
    expect(preview()).not.toContain("force");
  });
});

describe("ConfirmTaskContent: values the server would refuse", () => {
  it("flags a rate of 0 on its field and clears the message once the value is valid", () => {
    renderWith([{ key: "messagesPerSecond", defaultValue: "50", type: "input" }]);
    expect(screen.queryByRole("alert")).toBeNull();

    const field = screen.getByRole("textbox");
    fireEvent.change(field, { target: { value: "0" } });

    expect(screen.getByRole("alert").textContent).toBe("commonTasks.params.invalidPositiveInteger");
    expect(field.getAttribute("aria-invalid")).toBe("true");

    fireEvent.change(field, { target: { value: "10" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field.getAttribute("aria-invalid")).toBeNull();
  });
});

describe("ConfirmTaskContent: the confirm button and refused values", () => {
  function Opener({ onResult }: { onResult: (result: boolean) => void }) {
    const confirm = useConfirm();
    return (
      <button
        onClick={async () => onResult(await confirm({
          header: "Per user reindexing",
          message: <ConfirmTaskContent message="message" command={COMMAND} params={[{ key: "messagesPerSecond", defaultValue: "50", type: "input" }]} />,
        }))}
      >
        open
      </button>
    );
  }

  it("disables Start task while a rate is 0, and enables it again once it is valid", async () => {
    render(<ConfirmProvider><Opener onResult={() => {}} /></ConfirmProvider>);
    fireEvent.click(screen.getByText("open"));
    const start = await screen.findByRole("button", { name: "confirmTask.start" });
    expect(start).toHaveProperty("disabled", false);

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "0" } });
    expect(start).toHaveProperty("disabled", true);

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "5" } });
    expect(start).toHaveProperty("disabled", false);
  });
});
