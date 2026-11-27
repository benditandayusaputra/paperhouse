CREATE FUNCTION notify_notification_created() RETURNS trigger AS $$
BEGIN
    PERFORM pg_notify('ph_notifications', NEW.user_id::text);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER notifications_created
    AFTER INSERT OR UPDATE OF read_at ON notifications
    FOR EACH ROW EXECUTE FUNCTION notify_notification_created();
