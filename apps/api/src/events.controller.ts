import {
  Body, Controller, Delete, Get, Headers, Param, ParseUUIDPipe, Patch, Post, UseFilters,
} from "@nestjs/common";
import { AuthService } from "./auth";
import { AuthFilter } from "./auth.controller";
import { EventsService } from "./events.service";

@Controller()
@UseFilters(AuthFilter)
export class EventsController {
  constructor(private readonly events: EventsService, private readonly auth: AuthService) {}

  @Get("events")
  list() {
    return this.events.list();
  }

  @Get("events/:id")
  async detail(@Param("id", ParseUUIDPipe) id: string, @Headers("authorization") header?: string) {
    const user = header ? await this.auth.me(header) : undefined;
    return this.events.detail(id, user?.id);
  }

  @Post("events")
  async create(@Headers("authorization") header: string, @Body() body: unknown) {
    return this.events.create((await this.auth.me(header)).id, body);
  }

  @Patch("events/:id")
  async edit(@Param("id", ParseUUIDPipe) id: string, @Headers("authorization") header: string,
    @Body() body: unknown) {
    return this.events.edit(id, (await this.auth.me(header)).id, body);
  }

  @Delete("events/:id")
  async cancelEvent(@Param("id", ParseUUIDPipe) id: string, @Headers("authorization") header: string) {
    return this.events.cancelEvent(id, (await this.auth.me(header)).id);
  }

  @Post("events/:id/registrations")
  async register(@Param("id", ParseUUIDPipe) id: string, @Headers("authorization") header: string) {
    return this.events.register(id, (await this.auth.me(header)).id);
  }

  @Delete("events/:id/registrations/me")
  async withdraw(@Param("id", ParseUUIDPipe) id: string, @Headers("authorization") header: string) {
    return this.events.withdraw(id, (await this.auth.me(header)).id);
  }

  @Get("events/:id/dashboard")
  async dashboard(@Param("id", ParseUUIDPipe) id: string, @Headers("authorization") header: string) {
    return this.events.dashboard(id, (await this.auth.me(header)).id);
  }

  @Get("me/registrations")
  async mine(@Headers("authorization") header: string) {
    return this.events.mine((await this.auth.me(header)).id);
  }
}
