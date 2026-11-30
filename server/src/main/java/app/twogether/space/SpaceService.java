package app.twogether.space;

import app.twogether.common.ApiException;
import app.twogether.common.Times;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Couples' spaces (each with up to two members): setting it up, joining with the invite code, signing in,
 * editing it, and leaving it.
 */
@Service
public class SpaceService {

    /** What the sign-in screen should offer: set up, join with a code, or sign in. */
    public enum State { NEW, WAITING_FOR_PARTNER, FULL, OPEN }

    /** `displayName` is the short name shown in most places; `fullName` is for when it matters. */
    public record MemberView(UUID id, String displayName, String fullName, String nickname, LocalDate birthday, String gender) {}

    /** `leaveRequest`: someone asked to leave and is waiting for the other to approve, or null. */
    public record SpaceView(String name, LocalDate startDate, String inviteCode, OffsetDateTime inviteExpiresAt,
            List<MemberView> members, UUID me, LeaveRequests.LeaveRequest leaveRequest, String myUsername) {}

    private static final String USERNAME_RULE = "[a-z0-9._-]{3,40}";

    private final SpaceRepository spaces;
    private final MemberRepository members;
    private final PasswordEncoder passwords;
    private final LeaveRequests leaveRequests;
    /** Checked when a username does not exist, so a wrong username takes as long as a wrong password. */
    private final String dummyHash;

    public SpaceService(SpaceRepository spaces, MemberRepository members, PasswordEncoder passwords, LeaveRequests leaveRequests) {
        this.spaces = spaces;
        this.members = members;
        this.passwords = passwords;
        this.leaveRequests = leaveRequests;
        this.dummyHash = passwords.encode("not-a-real-password");
    }

    /**
     * What the sign-in screen offers. Any number of couples can use this server, so it's always
     * "open": start a new space, join a partner's with their code, or sign in.
     */
    public State state() {
        return State.OPEN;
    }

    /** A brand new space for a new couple, with me in it and an invite code for my partner. */
    @Transactional
    public Member setUp(String username, String password, String displayName, LocalDate startDate, String spaceName) {
        OffsetDateTime now = Times.now();
        String name = spaceName == null || spaceName.isBlank() ? "Us" : spaceName.trim();
        Member member = newMember(username, password, displayName, now);
        if (members.findByUsername(member.username()).isPresent()) {
            throw ApiException.conflict("That username is taken. Pick another one.");
        }
        UUID spaceId = UUID.randomUUID();
        insertSpace(spaceId, name, startDate, now);
        try {
            members.insert(member, spaceId);
        } catch (DuplicateKeyException e) {
            throw ApiException.conflict("That username is taken. Pick another one.");
        }
        return member;
    }

    /** A new space with a fresh invite code (8 random characters: a clash with another space is practically impossible). */
    private void insertSpace(UUID id, String name, LocalDate startDate, OffsetDateTime now) {
        spaces.insert(new OurSpace(id, name, startDate, InviteCodes.generate(), now, now));
    }

    @Transactional
    public Member join(String inviteCode, String username, String password, String displayName) {
        String code = InviteCodes.normalize(inviteCode);
        OurSpace space = code.isEmpty() ? null : spaces.findByInviteCodeForUpdate(code).orElse(null);
        if (space == null || !InviteCodes.matches(space.inviteCode(), code)) {
            throw ApiException.badRequest("That invite code is not right. Check it with your partner.");
        }
        if (space.inviteExpiresAt().isBefore(Times.now())) {
            throw ApiException.badRequest("That invite code has expired. Ask your partner to make a new one in the app.");
        }
        if (members.countInSpace(space.id()) >= 2) {
            throw ApiException.conflict("That space already has two members.");
        }
        Member member = newMember(username, password, displayName, Times.now());
        if (members.findByUsername(member.username()).isPresent()) {
            throw ApiException.conflict("That username is taken. Pick another one.");
        }
        members.insert(member, space.id());
        spaces.setInviteCode(space.id(), null); // both of us are here: nobody else can join
        return member;
    }

    public Member signIn(String username, String password) {
        Member member = members.findByUsername(normalize(username)).orElse(null);
        boolean ok = passwords.matches(password, member == null ? dummyHash : member.passwordHash());
        if (member == null || !ok) {
            throw ApiException.unauthorized("Wrong username or password.");
        }
        return member;
    }

    /** My space, as seen by me: only my space's members, and only my own username. */
    public SpaceView view(UUID me) {
        UUID spaceId = spaceOf(me);
        OurSpace space = spaces.find(spaceId).orElseThrow(() -> ApiException.notFound("Your space does not exist."));
        List<Member> people = members.inSpace(spaceId);
        List<MemberView> views = people.stream()
                .map(m -> new MemberView(m.id(), m.shortName(), m.displayName(), m.nickname(), m.birthday(), m.gender()))
                .toList();
        String myUsername = people.stream().filter(m -> m.id().equals(me)).map(Member::username).findFirst().orElse(null);
        return new SpaceView(space.name(), space.startDate(), space.inviteCode(), space.inviteExpiresAt(), views, me, leaveRequests.current(spaceId).orElse(null), myUsername);
    }

    /** My space's id; signed-in members always have one. */
    public UUID spaceOf(UUID me) {
        UUID space = members.spaceOf(me);
        if (space == null) {
            throw ApiException.unauthorized("Please sign in again.");
        }
        return space;
    }

    @Transactional
    public void updateSpace(UUID me, String name, LocalDate startDate) {
        if (name == null || name.isBlank()) {
            throw ApiException.badRequest("Give our space a name.");
        }
        spaces.update(spaceOf(me), name.trim(), startDate);
    }

    @Transactional
    public void updateProfile(UUID me, String fullName, String nickname, LocalDate birthday, String gender) {
        if (fullName == null || fullName.isBlank()) {
            throw ApiException.badRequest("Your name cannot be empty.");
        }
        members.updateProfile(me, fullName.trim(), birthday);
        if (nickname != null) {
            members.updateNickname(me, nickname.isBlank() ? null : nickname.trim());
        }
        if (gender != null) {
            String g = gender.trim().toLowerCase(java.util.Locale.ROOT);
            if (!g.isEmpty() && !java.util.Set.of("male", "female", "other").contains(g)) {
                throw ApiException.badRequest("Unknown gender.");
            }
            members.updateGender(me, g.isEmpty() ? null : g);
        }
    }

    /**
     * Deletes my account, my items and my sign-ins. If my partner stays, a new invite code lets
     * them invite someone again; if nobody is left, the space is deleted.
     */
    @Transactional
    public void leave(UUID me) {
        UUID spaceId = spaceOf(me);
        leaveRequests.clear(spaceId);
        members.delete(me);
        if (members.countInSpace(spaceId) == 0) {
            spaces.delete(spaceId);
        } else {
            spaces.setInviteCode(spaceId, InviteCodes.generate());
        }
    }

    /** Asking to leave while my partner is here: they must approve. */
    @Transactional
    public void requestLeave(UUID me) {
        UUID spaceId = spaceOf(me);
        if (members.countInSpace(spaceId) < 2) {
            throw ApiException.badRequest("You're the only one here, so you can leave straight away.");
        }
        leaveRequests.current(spaceId).filter(r -> !r.by().equals(me)).ifPresent(r -> {
            throw ApiException.conflict("Your partner has asked to leave. Answer their request first.");
        });
        leaveRequests.create(spaceId, me);
    }

    /** My partner's request to leave, approved by me: their account and what they added are removed. */
    @Transactional
    public UUID approveLeave(UUID me) {
        LeaveRequests.LeaveRequest r = leaveRequests.current(spaceOf(me))
                .orElseThrow(() -> ApiException.notFound("Nobody has asked to leave."));
        if (r.by().equals(me)) {
            throw ApiException.forbidden("Your partner has to approve this, not you.");
        }
        leave(r.by());
        return r.by();
    }

    /** Calls off a request to leave: the asker changed their mind, or the partner said no. */
    @Transactional
    public Optional<UUID> cancelLeave(UUID me) {
        UUID spaceId = spaceOf(me);
        Optional<UUID> by = leaveRequests.current(spaceId).map(LeaveRequests.LeaveRequest::by);
        leaveRequests.clear(spaceId);
        return by;
    }

    /** A fresh invite code (the old one stops working), while I'm still waiting for my partner. */
    @Transactional
    public void newInviteCode(UUID me) {
        UUID spaceId = spaceOf(me);
        if (members.countInSpace(spaceId) >= 2) {
            throw ApiException.conflict("Your partner is already here.");
        }
        spaces.setInviteCode(spaceId, InviteCodes.generate());
    }

    /** Checks my current password, then sets a new one. */
    @Transactional
    public void changePassword(UUID me, String current, String next) {
        Member member = members.findById(me).orElseThrow(() -> ApiException.unauthorized("Please sign in again."));
        if (!passwords.matches(current == null ? "" : current, member.passwordHash())) {
            throw ApiException.badRequest("Your current password is not right.");
        }
        Passwords.check(next, member.username());
        members.updatePassword(me, passwords.encode(next));
    }

    public boolean alone(UUID me) {
        return members.countInSpace(spaceOf(me)) < 2;
    }

    private Member newMember(String username, String password, String displayName, OffsetDateTime now) {
        String name = normalize(username);
        if (!name.matches(USERNAME_RULE)) {
            throw ApiException.badRequest("Usernames are 3 to 40 letters, numbers, dots, dashes or underscores.");
        }
        Passwords.check(password, name);
        return new Member(UUID.randomUUID(), name, passwords.encode(password), displayName.trim(), null, now);
    }

    private static String normalize(String username) {
        return username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
    }
}
