package com.linagora.admin.e2e.calendar.resources;

import java.util.List;

import com.linagora.admin.e2e.docker.CalendarStack;

/**
 * Resources altered in MongoDB, behind the side service's back. Since twake-calendar-side-service
 * #1191, WebAdmin refuses a blank name or an unknown icon, but resources stored before that
 * validation may still hold one: the console has to show them.
 */
final class StoredResources {
    private static final String MONGO_SERVICE = "mongo";
    private static final String DATABASE = "esn_docker";

    private final CalendarStack stack;

    StoredResources(CalendarStack stack) {
        this.stack = stack;
    }

    void removeName(String id) {
        update(id, "{$unset: {name: ''}}");
    }

    void setIcon(String id, String icon) {
        update(id, "{$set: {icon: '" + icon + "'}}");
    }

    private void update(String id, String update) {
        String script = "db.resources.updateOne({_id: ObjectId('" + id + "')}, " + update + ").modifiedCount";
        String output = stack.exec(MONGO_SERVICE, "mongosh", "--quiet", DATABASE, "--eval", script);
        if (!lastLine(output).equals("1")) {
            throw new IllegalStateException("Resource " + id + " not updated by " + update + ": " + output);
        }
    }

    private static String lastLine(String output) {
        List<String> lines = output.strip().lines().toList();
        return lines.isEmpty() ? "" : lines.getLast().strip();
    }
}
