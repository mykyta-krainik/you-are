CREATE TYPE "public"."lang" AS ENUM('en', 'uk', 'pt');--> statement-breakpoint
CREATE TYPE "public"."story_mode" AS ENUM('realistic', 'endless');--> statement-breakpoint
CREATE TYPE "public"."story_status" AS ENUM('active', 'won', 'lost');--> statement-breakpoint
CREATE TYPE "public"."turn_status" AS ENUM('generating', 'done', 'failed');--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rate_limits_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
CREATE TABLE "stories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"lang" "lang" NOT NULL,
	"wiki_lang" "lang" NOT NULL,
	"page_id" integer NOT NULL,
	"leader_name" text NOT NULL,
	"turning_point" jsonb NOT NULL,
	"mode" "story_mode" NOT NULL,
	"scores" jsonb,
	"summary" text DEFAULT '' NOT NULL,
	"status" "story_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stories_scores_match_mode" CHECK (("stories"."mode" = 'realistic') = ("stories"."scores" is not null)),
	CONSTRAINT "stories_endless_stays_active" CHECK ("stories"."mode" = 'realistic' or "stories"."status" = 'active')
);
--> statement-breakpoint
CREATE TABLE "turning_points" (
	"wiki_lang" "lang" NOT NULL,
	"page_id" integer NOT NULL,
	"lang" "lang" NOT NULL,
	"source_wiki_lang" "lang" NOT NULL,
	"source_page_id" integer NOT NULL,
	"items" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "turning_points_wiki_lang_page_id_lang_pk" PRIMARY KEY("wiki_lang","page_id","lang")
);
--> statement-breakpoint
CREATE TABLE "turns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"story_id" uuid NOT NULL,
	"round" integer NOT NULL,
	"narrative" text,
	"decision" text,
	"score_deltas" jsonb,
	"status" "turn_status" DEFAULT 'generating' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "turns_story_round_unique" UNIQUE("story_id","round"),
	CONSTRAINT "turns_round_non_negative" CHECK ("turns"."round" >= 0),
	CONSTRAINT "turns_done_has_narrative" CHECK ("turns"."status" <> 'done' or "turns"."narrative" is not null)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"generating_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_email_lowercase" CHECK ("users"."email" = lower("users"."email"))
);
--> statement-breakpoint
CREATE TABLE "wiki_cache" (
	"wiki_lang" "lang" NOT NULL,
	"page_id" integer NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"extract" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wiki_cache_wiki_lang_page_id_pk" PRIMARY KEY("wiki_lang","page_id")
);
--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stories" ADD CONSTRAINT "stories_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turns" ADD CONSTRAINT "turns_story_id_stories_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."stories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_sessions_user_id_idx" ON "auth_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "stories_user_updated_idx" ON "stories" USING btree ("user_id","updated_at" DESC NULLS LAST);