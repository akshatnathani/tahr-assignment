import {
  ArgumentsHost, Body, Catch, Controller, ExceptionFilter, Get, Headers, HttpCode,
  Ip, Post, ServiceUnavailableException, UseFilters,
} from "@nestjs/common";
import { AuthError, AuthService, Flow } from "./auth";


@Catch(AuthError)
export class AuthFilter implements ExceptionFilter<AuthError> {
  catch(error: AuthError, host: ArgumentsHost) {
    host.switchToHttp().getResponse().status(error.status).json({
      statusCode: error.status, message: error.message,
    });
  }
}

type Credentials = { email?: unknown; password?: unknown };

@Controller("auth")
@UseFilters(AuthFilter)
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private begin(flow: Flow, body: Credentials, ip: string) {
    if (process.env.NODE_ENV !== "development") {
      throw new ServiceUnavailableException("Console OTP delivery requires development mode.");
    }
    return this.auth.begin(flow, body, ip);
  }

  @Post("signup")
  @HttpCode(202)
  signup(@Body() body: Credentials, @Ip() ip: string) {
    return this.begin("signup", body, ip);
  }

  @Post("login")
  @HttpCode(202)
  login(@Body() body: Credentials, @Ip() ip: string) {
    return this.begin("login", body, ip);
  }

  @Post("verify-otp")
  @HttpCode(200)
  verify(@Body() body: { challengeId?: unknown; otp?: unknown }) {
    return this.auth.verify(body);
  }

  @Get("me")
  me(@Headers("authorization") header?: string) {
    return this.auth.me(header);
  }
}
