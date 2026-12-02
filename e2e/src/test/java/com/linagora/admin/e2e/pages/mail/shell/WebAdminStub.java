package com.linagora.admin.e2e.pages.mail.shell;

import java.net.URI;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.function.UnaryOperator;

import com.linagora.admin.e2e.backend.WebAdmin;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Request;
import com.microsoft.playwright.Route;

/**
 * Rewrites, for the browser of one test only, the answer of a WebAdmin GET endpoint. For states a
 * shared backend cannot produce on demand (a degraded component, a dead-lettered event: the event
 * bus retries a failing listener for minutes before dead-lettering) without touching what other
 * tests see.
 */
public final class WebAdminStub {
    private WebAdminStub() {
    }

    private static Map<String, String> headers() {
        return Map.of("Content-Type", "application/json", "Access-Control-Allow-Origin", "*");
    }

    /** Answers GET requests whose path matches with {@code body}. */
    public static void answer(Page page, Predicate<String> path, String body) {
        page.route(url -> path.test(java.net.URI.create(url).getRawPath()), route -> {
            if (!route.request().method().equals("GET")) {
                route.fallback();
                return;
            }
            route.fulfill(new Route.FulfillOptions().setStatus(200).setHeaders(headers()).setBody(body));
        });
    }

    /** Answers GET requests whose path matches with the body {@code body} computes from the request URL (path and query). */
    public static void answerEach(Page page, Predicate<String> path, Function<java.net.URI, String> body) {
        page.route(url -> path.test(java.net.URI.create(url).getRawPath()), route -> {
            if (!route.request().method().equals("GET")) {
                route.fallback();
                return;
            }
            route.fulfill(new Route.FulfillOptions().setStatus(200).setHeaders(headers())
                .setBody(body.apply(java.net.URI.create(route.request().url()))));
        });
    }

    /** Lets GET requests whose path matches reach WebAdmin, then rewrites the body of the answer, keeping its status. */
    public static void rewrite(Page page, WebAdmin webAdmin, Predicate<String> path, Function<String, String> rewriter) {
        rewrite(page, webAdmin, path, null, rewriter);
    }

    /**
     * Lets GET requests whose path matches reach WebAdmin, then rewrites the answer: its body, and its status
     * when {@code status} is not null (the real status of a rewritten state is often not the one of the shared stack).
     */
    public static void rewrite(Page page, WebAdmin webAdmin, Predicate<String> path, Integer status, Function<String, String> rewriter) {
        page.route(url -> path.test(java.net.URI.create(url).getRawPath()), route -> {
            if (!route.request().method().equals("GET")) {
                route.fallback();
                return;
            }
            // Fetched from the test JVM: the browser alone knows how to resolve WebAdmin's host
            WebAdmin.Response response = webAdmin.get(pathAndQuery(route.request()));
            route.fulfill(new Route.FulfillOptions().setStatus(status == null ? response.status() : status)
                .setHeaders(headers()).setBody(rewriter.apply(response.body())));
        });
    }

    /**
     * Answers a held request with what WebAdmin answers to the same request once {@code rewriter} altered its
     * path and query: sends what the browser would not, a value the admin app refuses to send for instance.
     * Sent from the test JVM: the browser alone knows how to resolve WebAdmin's host.
     */
    public static void forwardRewritten(Route route, WebAdmin webAdmin, UnaryOperator<String> rewriter) {
        Request request = route.request();
        WebAdmin.Response response = webAdmin.send(request.method(), rewriter.apply(pathAndQuery(request)), request.postData());
        route.fulfill(new Route.FulfillOptions().setStatus(response.status()).setHeaders(headers()).setBody(response.body()));
    }

    private static String pathAndQuery(Request request) {
        URI uri = URI.create(request.url());
        return uri.getRawPath() + Optional.ofNullable(uri.getRawQuery()).map(query -> "?" + query).orElse("");
    }

    /** Answers requests of {@code method} whose path matches with {@code status} and {@code body}, without reaching WebAdmin. */
    public static void answer(Page page, String method, Predicate<String> path, int status, String body) {
        page.route(url -> path.test(java.net.URI.create(url).getRawPath()), route -> {
            if (!route.request().method().equals(method)) {
                route.fallback();
                return;
            }
            route.fulfill(new Route.FulfillOptions().setStatus(status).setHeaders(headers()).setBody(body));
        });
    }

    /** Fails GET requests whose path matches as a network failure would (WebAdmin unreachable). */
    public static void abort(Page page, Predicate<String> path) {
        page.route(url -> path.test(java.net.URI.create(url).getRawPath()), route -> {
            if (!route.request().method().equals("GET")) {
                route.fallback();
                return;
            }
            route.abort();
        });
    }
}
