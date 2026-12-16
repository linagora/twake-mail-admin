package com.linagora.admin.e2e.calendar.domains;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;
import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.regex.Pattern;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.parallel.ResourceLock;

import com.fasterxml.jackson.databind.JsonNode;
import com.linagora.admin.e2e.CalendarAdminE2ETest;
import com.linagora.admin.e2e.backend.CalendarFixtures;
import com.linagora.admin.e2e.backend.Ids;
import com.linagora.admin.e2e.backend.WebAdmin;
import com.linagora.admin.e2e.pages.AdminApp;
import com.linagora.admin.e2e.pages.calendar.domains.CalendarDomainPage;
import com.microsoft.playwright.Download;
import com.microsoft.playwright.FileChooser;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Request;
import com.microsoft.playwright.options.AriaRole;
import com.microsoft.playwright.options.FilePayload;

/**
 * The domain address books of open-paas.org. Nothing provisions the dab: the side service creates
 * it on the first import, export and clear then work on it. Copy is refused with 400 (environment
 * limitation): the test checks that the console sends the documented request and reports the
 * refusal inside the dialog.
 */
@ResourceLock(DomainLocks.OPEN_PAAS)
class DomainContactsTest extends CalendarAdminE2ETest {
    private static final String DAB = "Shared domain address book";
    private static final String MEMBERS = "Domain members";

    @Test
    @DisplayName("DCON-01 Domain address books and their actions")
    void domainAddressBooksAndTheirActions(AdminApp app) {
        CalendarDomainPage detail = new CalendarDomainPage(app).open(CalendarFixtures.DOMAIN).expand(CalendarDomainPage.CONTACTS);

        Locator dab = detail.addressBookRow(DAB);
        assertThat(dab.getByRole(AriaRole.BUTTON)).hasCount(4);
        for (String action : new String[] {"Export the address book (vCard)", "Import contacts (vCard)",
            "Copy users from another domain", "Clear contacts"}) {
            assertThat(button(dab, action)).isVisible();
        }
        Locator members = detail.addressBookRow(MEMBERS);
        assertThat(members.getByRole(AriaRole.BUTTON)).hasCount(1);
        assertThat(button(members, "Export the address book (vCard)")).isVisible();
    }

    @Test
    @DisplayName("DCON-02 Import vCards into the domain address book")
    void importVCardsIntoDomainAddressBook(AdminApp app, Page page, WebAdmin webAdmin) {
        CalendarDomainPage detail = new CalendarDomainPage(app).open(CalendarFixtures.DOMAIN).expand(CalendarDomainPage.CONTACTS);
        Locator dab = detail.addressBookRow(DAB);
        String uid = Ids.unique("qa");

        FileChooser chooser = page.waitForFileChooser(() -> button(dab, "Import contacts (vCard)").click());
        Request request = page.waitForRequest(r -> r.url().contains("/domains/open-paas.org/addressbooks/dab?action=import"),
            () -> chooser.setFiles(vCardFile(uid, "QA Contact")));
        assertThat(request.method()).isEqualTo("POST");
        assertThat(request.postData()).contains("FN:QA Contact");
        // The side service creates a missing dab on import
        expectCompletedTask(app, webAdmin);
        assertThat(app.toasts().getByText("Error importing contacts")).hasCount(0);
        assertThat(button(dab, "Import contacts (vCard)")).isEnabled();

        detail.expand(CalendarDomainPage.CONTACTS).expand(CalendarDomainPage.CONTACTS);
        Request[] export = new Request[1];
        Download download = page.waitForDownload(() -> export[0] = page.waitForRequest(
            r -> r.url().contains("/domains/open-paas.org/addressbooks/dab?action=export"),
            () -> button(detail.addressBookRow(DAB), "Export the address book (vCard)").click()));
        assertThat(export[0].method()).isEqualTo("POST");
        assertThat(contentOf(download)).contains(uid);
    }

    @Test
    @DisplayName("DCON-03 Copy users from another domain")
    void copyUsersFromAnotherDomain(AdminApp app, Page page, CalendarFixtures fixtures) {
        String source = fixtures.newDomain("qa-source");
        CalendarDomainPage detail = new CalendarDomainPage(app).open(CalendarFixtures.DOMAIN).expand(CalendarDomainPage.CONTACTS);

        Locator dialog = openCopyDialog(app, detail);
        assertThat(dialog).containsText("Copying again updates the existing contacts and never deletes any.");
        Locator submit = dialog.getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Copy users"));
        Locator sourceDomain = dialog.getByLabel("Source domain");
        assertThat(submit).isDisabled();

        sourceDomain.fill("open-paas.org");
        assertThat(dialog.getByText("The source domain must differ from the current domain")).isVisible();
        assertThat(submit).isDisabled();
        sourceDomain.fill("bad domain");
        assertThat(dialog.getByText("Invalid domain", new Locator.GetByTextOptions().setExact(true))).isVisible();
        assertThat(submit).isDisabled();
        sourceDomain.fill(source);
        assertThat(dialog.getByText("Invalid domain", new Locator.GetByTextOptions().setExact(true))).hasCount(0);
        dialog.getByLabel("LDAP filter (optional)").fill("(employeeType=student)");
        assertThat(submit).isEnabled();

        Request request = page.waitForRequest(r -> r.url().contains("action=copyFrom"), submit::click);
        assertThat(request.url()).contains("/domains/open-paas.org/addressbooks/dab?action=copyFrom&sourceDomain=" + source)
            .contains("ldapFilter=");
        // Environment limitation: copyFrom is refused with 400, shown in the dialog with the server message
        Locator error = app.dialogError();
        assertThat(error).isVisible();
        assertThat(error).containsText("Error copying users");
        assertThat(error).containsText("Server message:");
        assertThat(sourceDomain).hasValue(source);
        assertThat(app.toasts().getByText("Error copying users")).hasCount(0);
    }

    @Test
    @DisplayName("DCON-04 Clear the domain address book")
    void clearDomainAddressBook(AdminApp app, Page page, WebAdmin webAdmin) {
        ensureDomainAddressBook(webAdmin);
        CalendarDomainPage detail = new CalendarDomainPage(app).open(CalendarFixtures.DOMAIN).expand(CalendarDomainPage.CONTACTS);

        button(detail.addressBookRow(DAB), "Clear contacts").click();
        Locator dialog = app.dialog();
        assertThat(dialog).containsText("This permanently deletes the contacts of the address book. This cannot be undone.");
        Locator submit = dialog.getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Clear contacts"));
        Locator confirmation = dialog.getByLabel("Type " + CalendarFixtures.DOMAIN + " to confirm");
        Locator sourceDomain = dialog.getByLabel("Only contacts with a mail address in domain (optional)");
        assertThat(submit).isDisabled();

        sourceDomain.fill("bad domain");
        assertThat(dialog.getByText("Invalid domain", new Locator.GetByTextOptions().setExact(true))).isVisible();
        confirmation.fill(CalendarFixtures.DOMAIN);
        assertThat(submit).isDisabled();
        sourceDomain.fill("");
        assertThat(dialog.getByText("Invalid domain", new Locator.GetByTextOptions().setExact(true))).hasCount(0);
        // The technical id no longer confirms it: the name of the domain emptied does
        confirmation.fill("dab");
        assertThat(submit).isDisabled();
        confirmation.fill(CalendarFixtures.DOMAIN);
        assertThat(submit).isEnabled();

        Request request = page.waitForRequest(r -> r.url().contains("/addressbooks/dab/contacts"), submit::click);
        assertThat(request.method()).isEqualTo("DELETE");
        assertThat(request.url()).endsWith("/domains/open-paas.org/addressbooks/dab/contacts");
        assertThat(dialog).isHidden();
        expectCompletedTask(app, webAdmin);
        assertThat(app.toasts().getByText("Error clearing contacts")).hasCount(0);
    }

    @Test
    @DisplayName("X-01 Toasts stay readable while a dialog is open")
    void toastsStayReadableWhileDialogIsOpen(AdminApp app, Page page) {
        CalendarDomainPage detail = new CalendarDomainPage(app).open(CalendarFixtures.DOMAIN).expand(CalendarDomainPage.CONTACTS);
        // The import toasts the task it created
        FileChooser chooser = page.waitForFileChooser(() -> button(detail.addressBookRow(DAB), "Import contacts (vCard)").click());
        chooser.setFiles(vCardFile(Ids.unique("qa"), "X"));
        assertThat(app.toast("Task created")).isVisible();
        Locator dialog = openCopyDialog(app, detail);

        // Role based locators only see the accessibility tree: aria-hidden toasts would not be found
        assertThat(dialog).isVisible();
        assertThat(app.toasts()).hasAttribute("aria-label", Pattern.compile("^Notifications \\(F8\\)$"));
        Locator toast = app.toast("Task created");
        assertThat(toast).isVisible();
        assertThat(app.toasts().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Close").setExact(true)))
            .not().hasCount(0);
        assertThat(toast.getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Close").setExact(true))).hasCount(1);
    }

    /** The dab exists once a contact was imported into it: neither Sabre nor the side service provisions it. */
    private static void ensureDomainAddressBook(WebAdmin webAdmin) {
        JsonNode task = webAdmin.runTask("POST", "/domains/" + CalendarFixtures.DOMAIN + "/addressbooks/dab?action=import",
            vCard(Ids.unique("qa"), "QA Seed"));
        assertThat(task.path("status").asText()).isEqualTo("completed");
    }

    /** Waits for the task of the "Task created" toast to complete. */
    private static void expectCompletedTask(AdminApp app, WebAdmin webAdmin) {
        Locator link = app.toast("Task created").getByRole(AriaRole.LINK);
        assertThat(link).hasText(AdminApp.TASK_TOAST_LINK);
        JsonNode task = webAdmin.awaitTask(AdminApp.taskIdOf(link));
        assertThat(task.path("status").asText()).isEqualTo("completed");
    }

    private static String vCard(String uid, String fullName) {
        return "BEGIN:VCARD\r\nVERSION:3.0\r\nUID:" + uid + "\r\nFN:" + fullName + "\r\n"
            + "EMAIL:qa.contact@example.com\r\nEND:VCARD\r\n";
    }

    private static FilePayload vCardFile(String uid, String fullName) {
        return new FilePayload("x.vcf", "text/vcard", vCard(uid, fullName).getBytes(StandardCharsets.UTF_8));
    }

    private static String contentOf(Download download) {
        try {
            return Files.readString(download.path(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static Locator openCopyDialog(AdminApp app, CalendarDomainPage detail) {
        button(detail.addressBookRow(DAB), "Copy users from another domain").click();
        Locator dialog = app.dialog();
        assertThat(dialog.getByRole(AriaRole.HEADING)).hasText("Copy users from another domain — open-paas.org");
        return dialog;
    }

    private static Locator button(Locator row, String title) {
        return row.getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName(title).setExact(true));
    }
}
