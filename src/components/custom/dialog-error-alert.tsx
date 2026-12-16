import ErrorDisplayer from "./error-displayer";

interface Props {
  title: string;
  error: unknown;
}

/**
 * A refusal of the server shown inside the dialog that sent the request, above its buttons:
 * the dialog stays open with the typed values, and the error does not go away by itself.
 */
export default function DialogErrorAlert({ title, error }: Props) {
  return (
    <div role="alert" className="border-l-4 border-red-500 bg-red-50 text-red-800 p-3 text-sm">
      <p className="font-medium">{title}</p>
      <ErrorDisplayer error={error} />
    </div>
  );
}
