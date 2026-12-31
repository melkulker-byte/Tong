use axum::{Json, http::StatusCode, response::{IntoResponse, Response}};

pub enum Error {
    SignIn,
    NotFound,
    Refused(StatusCode, &'static str),
    Server(anyhow::Error),
}
pub type Result<T> = std::result::Result<T, Error>;

pub fn bad(message: &'static str) -> Error {
    Error::Refused(StatusCode::UNPROCESSABLE_ENTITY, message)
}

pub fn too_many(message: &'static str) -> Error {
    Error::Refused(StatusCode::TOO_MANY_REQUESTS, message)
}

impl<E: Into<anyhow::Error>> From<E> for Error {
    fn from(e: E) -> Self {
        Error::Server(e.into())
    }
}

impl IntoResponse for Error {
    fn into_response(self) -> Response {
        let (code, message) = match self {
            Error::SignIn => (StatusCode::UNAUTHORIZED, "Tell us your name first."),
            Error::NotFound => (StatusCode::NOT_FOUND, "We couldn’t find that."),
            Error::Refused(code, message) => (code, message),
            Error::Server(e) => {
                tracing::error!("{e:#}");
                (StatusCode::INTERNAL_SERVER_ERROR, "Something broke on our side. Try again.")
            }
        };
        (code, Json(serde_json::json!({ "message": message }))).into_response()
    }
}
