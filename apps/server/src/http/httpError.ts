/** An error with the HTTP status to answer it with. */
export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const notFound = (message = "not found"): HttpError => new HttpError(404, message);
