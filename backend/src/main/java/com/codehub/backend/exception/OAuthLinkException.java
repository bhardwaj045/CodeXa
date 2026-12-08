package com.codehub.backend.exception;

public class OAuthLinkException extends RuntimeException {
    public OAuthLinkException(String message) {
        super(message);
    }

    public OAuthLinkException(String message, Throwable cause) {
        super(message, cause);
    }
}
