package com.linagora.admin.e2e.pages;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import java.util.regex.Pattern;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;

/**
 * Entry point of the page objects: the admin app shell (sidebar, toasts, confirmation dialog),
 * common to the Mail and the Calendar flavours.
 *
 * <p><b>Locate by role and accessible name</b> ({@code getByRole}, {@code getByLabel}, visible
 * text), never by CSS class: the app is built with shadcn + tailwind, whose classes are styling,
 * not identity. Prefer {@code PlaywrightAssertions.assertThat(locator)}: it retries until the
 * timeout, so it does not race the rendering.
 */
public class AdminApp {
    private final Page page;

    public AdminApp(Page page) {
        this.page = page;
    }

    public Page page() {
        return page;
    }

    /** Opens a route of the app, {@code "/"} or {@code "/users/user/bob%40example.com"}, and waits for the shell. */
    public AdminApp open(String path) {
        page.navigate(path);
        assertThat(sidebar()).isVisible();
        return this;
    }

    public Locator sidebar() {
        return page.locator("[data-sidebar=sidebar]").first();
    }

    /** Clicks an entry of the sidebar, by its visible name ("Users", "Domains"...). */
    public AdminApp navigate(String entry) {
        sidebar().getByRole(AriaRole.LINK, new Locator.GetByRoleOptions().setName(entry).setExact(true)).click();
        return this;
    }

    public Locator main() {
        return page.locator("main");
    }

    /** The title of the current page. */
    public Locator heading() {
        return main().getByRole(AriaRole.HEADING).first();
    }

    public Locator button(String name) {
        return page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName(name).setExact(true));
    }

    /**
     * The open dialog: confirmation, task parameters, details... Not the one fading out: Radix gives the rest
     * of the page back to the accessibility tree as soon as a dialog closes, before its exit animation ends.
     */
    public Locator dialog() {
        return page.getByRole(AriaRole.DIALOG).and(page.locator("[data-state=open]"));
    }

    /** Clicks "Confirm" in the open dialog and waits for it to close. */
    public AdminApp confirm() {
        dialog().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Confirm").setExact(true)).click();
        assertThat(dialog()).isHidden();
        return this;
    }

    /** Clicks "Confirm" in the open dialog without expecting it to close (validation, refusal). */
    public AdminApp clickConfirm() {
        dialog().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Confirm").setExact(true)).click();
        return this;
    }

    /** Clicks the confirm button of the open dialog, named after its action ("Cancel task"), and waits for it to close. */
    public AdminApp confirm(String label) {
        dialog().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName(label).setExact(true)).click();
        assertThat(dialog()).isHidden();
        return this;
    }

    public AdminApp cancel() {
        return cancel("Cancel");
    }

    /** Dismisses the open dialog with its cancel button, when it is named ("Keep running"). */
    public AdminApp cancel(String label) {
        dialog().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName(label).setExact(true)).click();
        assertThat(dialog()).isHidden();
        return this;
    }

    /** The error shown inside the open dialog. */
    public Locator dialogError() {
        return dialog().getByRole(AriaRole.ALERT);
    }

    /** The toasts region ("Notifications"). */
    public Locator toasts() {
        return page.getByRole(AriaRole.REGION, new Page.GetByRoleOptions().setName(Pattern.compile("Notifications")));
    }

    /** A toast containing {@code text}. Toasts vanish after a few seconds: assert right after the action. */
    public Locator toast(String text) {
        return toasts().getByRole(AriaRole.STATUS).filter(new Locator.FilterOptions().setHasText(text))
            .or(toasts().locator("li").filter(new Locator.FilterOptions().setHasText(text))).first();
    }

    /** The Run button of a task row, named after its task: "Run <task>". */
    public static final Pattern RUN_TASK_BUTTON = Pattern.compile("^Run ");

    /** The link of a "Task created" toast: "<task name> — Task <first 8 characters of its id>". */
    public static final Pattern TASK_TOAST_LINK = Pattern.compile("^.+ — Task [0-9a-f]{8}$");

    /** The full id of the task a toast link leads to: its href is /task/<id>. */
    public static String taskIdOf(Locator link) {
        String href = link.getAttribute("href");
        return href.substring(href.lastIndexOf('/') + 1);
    }

    /**
     * Follows a toast link by dispatching a click on the link itself, neither with the mouse nor
     * from the keyboard. With the mouse: a quick task ends right after its "Task created" toast
     * shows up, and its outcome toast then slides in from below, over the earlier toast, so a
     * click landing during that animation misses the link. From the keyboard: the dialog that
     * started the task gives the focus back to its trigger on a timer, once it is unmounted, so
     * that restore can steal the focus from the link before Enter is pressed, and the link is
     * never followed.
     */
    public static void follow(Locator toastLink) {
        toastLink.dispatchEvent("click");
    }

    public AdminApp expectToast(String text) {
        assertThat(toast(text)).isVisible();
        return this;
    }

    /** A collapsible section of a detail page, by its title: opens it if it is collapsed. */
    public Locator section(String title) {
        return main().getByText(title, new Locator.GetByTextOptions().setExact(true)).first();
    }
}
