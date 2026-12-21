//! Differential against `std.unicode`: the delegated Tachyon validator must agree with
//! the standard library on every boundary without rejecting a valid message.

const std = @import("std");
const testing = std.testing;
const tachyon = @import("tachyon");

/// Every lead-class boundary and the first and last byte of each continuation range.
const interesting = [_]u8{
    0x00, 0x01, 0x41, 0x7e, 0x7f,
    0x80, 0x81, 0xbe, 0xbf,
    0xc0, 0xc1, 0xc2, 0xdf, // 0xc0 and 0xc1 can lead an overlong form
    0xe0, 0xe1, 0xec, 0xed,
    0xee, 0xef,
    0xa0, 0x9f, // the two edges of 0xed's narrowed range
    0xf0, 0xf1, 0xf3, 0xf4, 0xf5, // 0xf5 leads past U+10FFFF
    0x90, 0x8f, // the two edges of 0xf0's and 0xf4's narrowed range
    0xfe, 0xff,
};

/// Folds a buffer one byte at a time, the harshest split. `feed` rejects a byte that
/// cannot begin or continue, `finish` rejects a message ending mid-sequence.
fn mine_validates(buffer: []const u8) bool {
    var state: tachyon.Utf8State = .{};
    for (buffer) |byte| {
        state = state.feed(&.{byte}) catch return false;
    }
    state.finish() catch return false;
    return true;
}

fn expect_agreement(buffer: []const u8) !void {
    try testing.expectEqual(std.unicode.utf8ValidateSlice(buffer), mine_validates(buffer));
}

test "every sequence of up to three interesting bytes agrees with std" {
    var buffer: [3]u8 = undefined;
    var prng = std.Random.DefaultPrng.init(0x5eed_1234);

    for (0..interesting.len) |first| {
        buffer[0] = interesting[first];
        try expect_agreement(buffer[0..1]);

        for (0..interesting.len) |second| {
            buffer[1] = interesting[second];
            try expect_agreement(buffer[0..2]);

            for (0..interesting.len) |third| {
                buffer[2] = interesting[third];
                try expect_agreement(buffer[0..3]);
            }
        }
    }

    for (0..20_000) |_| {
        const len = 1 + prng.random().uintLessThan(usize, 3);
        for (0..len) |index| buffer[index] = prng.random().int(u8);
        try expect_agreement(buffer[0..len]);
    }
}

test "a valid sequence split at every point is still valid" {
    const sequences = [_][]const u8{
        "hello",
        "\xc3\xa9", // U+00E9
        "\xe2\x82\xac", // U+20AC
        "\xf0\x9f\x92\xa9", // U+1F4A9, four bytes
        "\xef\xbf\xbd", // U+FFFD
    };
    for (sequences) |sequence| {
        for (0..sequence.len) |split| {
            var state = tachyon.Utf8State{};
            state = try state.feed(sequence[0..split]);
            state = try state.feed(sequence[split..]);
            try state.finish();
        }
    }
}

test "a sequence truncated at the end is invalid however it was split" {
    const sequences = [_][]const u8{ "\xc3", "\xe2\x82", "\xf0\x9f\x92", "\xed\x9f" };
    for (sequences) |sequence| {
        for (0..sequence.len) |split| {
            var state = tachyon.Utf8State{};
            state = try state.feed(sequence[0..split]);
            state = try state.feed(sequence[split..]);
            try testing.expectError(error.InvalidUtf8, state.finish());
        }
    }
}

test "the narrowings are the only reason a lead byte is special" {
    const rejected = [_][]const u8{
        "\xc0\x80",
        "\xc1\xbf",
        "\xe0\x80\x80",
        "\xe0\x9f\xbf",
        "\xed\xa0\x80",
        "\xed\xbf\xbf",
        "\xf0\x80\x80\x80",
        "\xf0\x8f\xbf\xbf",
        "\xf4\x90\x80\x80",
        "\xf5\x80\x80\x80",
        "\xc2",
        "\x80",
        "\xfe",
    };
    for (rejected) |sequence| try expect_agreement(sequence);
}
